import { spawn, type ChildProcess } from "node:child_process";
import { createServer, request } from "node:http";
import { freePort, host, listen, localEnv, ready, secret, stop } from "./local";
import { mailbox } from "./mail";

type AuthOptions = { binary: string; cwd: string; database: string; site: string; addresses: string[]; linkMode?: boolean };

export async function withAuth(options: AuthOptions, run: (auth: {
  origin: string; key: string; code: (address: string) => Promise<string>; rotations: () => number;
}) => Promise<void>) {
  const key = "sb_publishable_" + secret();
  const port = await freePort();
  const mail = await mailbox(options.addresses);
  let rotations = 0;
  // Standalone Auth serves routes at /. Only adapt the SDK URL prefix.
  // Never synthesize auth responses, JWTs or confirmation codes here.
  const gateway = createServer((req, res) => {
    if (req.url === "/otp.html" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end("<html><body><p>{{ .Token }}</p></body></html>");
    }
    const route = req.url?.slice("/auth/v1".length);
    const confirmation = options.linkMode && req.method === "GET" && route?.startsWith("/verify?");
    if (!req.url?.startsWith("/auth/v1/") || !route || (!confirmation && req.headers.apikey !== key) ||
        !/^\/(signup|verify|user|token|logout|otp)(\?|$)/.test(route)) {
      res.writeHead(404);
      return res.end();
    }
    const upstream = request({ hostname: host, port, method: req.method, path: route,
      headers: { ...req.headers, host: host + ":" + port },
    }, reply => {
      if (reply.statusCode && reply.statusCode >= 500) console.error("Auth request failed", route.split("?")[0], reply.statusCode);
      if (reply.statusCode === 200 && route.startsWith("/token?grant_type=refresh_token")) rotations++;
      res.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(res);
    });
    upstream.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
  });
  let auth: ChildProcess | undefined;
  try {
    const origin = "http://" + host + ":" + await listen(gateway);
    const db = options.database + "?sslmode=disable";
    auth = spawn(options.binary, [], {
      cwd: options.cwd, stdio: "ignore",
      env: {
        ...localEnv, GOTRUE_API_HOST: host, GOTRUE_API_PORT: String(port), PORT: String(port),
        API_EXTERNAL_URL: origin + "/auth/v1", GOTRUE_SITE_URL: options.site,
        GOTRUE_DB_DRIVER: "postgres", DB_NAMESPACE: "auth", DATABASE_URL: db, GOTRUE_DB_DATABASE_URL: db,
        // Short-lived test tokens exercise the SDK's proactive renewal path.
        GOTRUE_JWT_SECRET: secret(), GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_EXP: "75",
        GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: "false",
        GOTRUE_URI_ALLOW_LIST: options.site + "/account/confirm",
        ...(options.linkMode ? {
          GOTRUE_SMTP_MAX_FREQUENCY: "1s",
          GOTRUE_MAILER_URLPATHS_CONFIRMATION: "/auth/v1/verify",
          GOTRUE_MAILER_URLPATHS_MAGIC_LINK: "/auth/v1/verify",
          GOTRUE_MAILER_URLPATHS_RECOVERY: "/auth/v1/verify",
        } : { GOTRUE_MAILER_TEMPLATES_CONFIRMATION: origin + "/otp.html" }),
        GOTRUE_SMTP_HOST: host, GOTRUE_SMTP_PORT: String(mail.port), GOTRUE_SMTP_ADMIN_EMAIL: "auth@example.test",
        GOTRUE_SMTP_SENDER_NAME: "CarryLink Test", GOTRUE_RATE_LIMIT_EMAIL_SENT: "10",
      },
    });
    await ready(auth, "http://" + host + ":" + port + "/health", 200, "Supabase Auth");
    await run({ origin, key, code: mail.code, rotations: () => rotations });
  } finally {
    try { await stop(auth); }
    finally {
      gateway.close();
      gateway.closeAllConnections();
      mail.close();
    }
  }
}
