import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";

export const host = "127.0.0.1";
export const secret = () => randomBytes(32).toString("hex");

// Keep existing developer databases, Auth secrets and external SMTP configuration
// out of every subprocess. GoTrue and the test databases run in an empty directory.
export const localEnv = {
  PATH: process.env.PATH, HOME: process.env.HOME, LANG: "C",
  NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "development",
} as const;

export async function listen(server: Server) {
  server.listen(0, host);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  return address.port;
}

export async function freePort() {
  const temp = createServer();
  const port = await listen(temp);
  await new Promise<void>(resolve => temp.close(() => resolve()));
  return port;
}

export async function stop(child?: ChildProcess) {
  if (!child || child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 8000);
  try { await exited; } finally { clearTimeout(timer); }
}

export async function ready(child: ChildProcess, target: string, expected: number, label: string) {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(label + " exited before readiness");
    const response = await fetch(target, { signal: AbortSignal.timeout(10000), redirect: "error" }).catch(() => undefined);
    await response?.body?.cancel();
    if (response?.status === expected) return;
    if (response) throw new Error(label + " readiness returned " + response.status);
    await delay(200);
  }
  throw new Error(label + " readiness timeout");
}

// Allocate two new databases in a brand-new temporary cluster. No external
// connection string is accepted. Dispose of only this run's private directory.
export async function withLocalDatabases(run: (db: {
  cwd: string; authUrl: string; draftsUrl: string; authDb: Client;
}) => Promise<void>) {
  const port = await freePort();
  const cwd = mkdtempSync(join(tmpdir(), "cl-auth-"));
  const data = join(cwd, "data");
  const passfile = join(cwd, "bootstrap");
  const password = secret();
  const url = "postgresql://cl_test:" + password + "@" + host + ":" + port + "/";
  const opts = { cwd, env: localEnv, stdio: "ignore" as const };
  let pg: ChildProcess | undefined;
  let authDb: Client | undefined;
  try {
    writeFileSync(passfile, password + "\n", { mode: 0o600 });
    execFileSync("initdb", ["-D", data, "--auth=scram-sha-256", "--username=cl_test",
      "--encoding=UTF8", "--locale=C", "--pwfile=" + passfile], opts);
    unlinkSync(passfile);
    pg = spawn("postgres", ["-D", data, "-h", host, "-p", String(port), "-c", "unix_socket_directories="], opts);
    const admin = new Client({ connectionString: url + "postgres" });
    for (let i = 0; i < 100; i++) {
      if (pg.exitCode !== null) throw new Error("Disposable PostgreSQL exited early");
      try {
        execFileSync("pg_isready", ["-h", host, "-p", String(port), "-U", "cl_test", "-d", "postgres"], opts);
        break;
      } catch { await delay(100); }
    }
    await admin.connect();
    try {
      // Official Auth migrations grant SELECT to this infrastructure role.
      await admin.query("CREATE ROLE postgres NOLOGIN");
      await admin.query("CREATE DATABASE carrylink_auth_test");
      await admin.query("CREATE DATABASE carrylink_drafts_test_auth");
    } finally { await admin.end(); }
    const authUrl = url + "carrylink_auth_test";
    const draftsUrl = url + "carrylink_drafts_test_auth";
    authDb = new Client({ connectionString: authUrl });
    await authDb.connect();
    await authDb.query("CREATE SCHEMA auth");
    await authDb.query("ALTER DATABASE carrylink_auth_test SET search_path = auth, public");
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy", "--config", "prisma.drafts.config.ts"],
      { env: { ...localEnv, CARRYLINK_DRAFT_DATABASE_URL: draftsUrl }, stdio: "ignore" });
    await run({ cwd, authUrl, draftsUrl, authDb });
  } finally {
    try { await authDb?.end(); }
    finally {
      await stop(pg);
      rmSync(cwd, { recursive: true, force: true });
    }
  }
}
