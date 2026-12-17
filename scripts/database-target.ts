/** Never print connection strings. Fixture and personal data use distinct databases. */
function requireLocalTarget(raw: string | undefined, pattern: RegExp, env: NodeJS.ProcessEnv) {
  const refuse = () => new Error("Database operation refused: expected a dedicated loopback database in a non-production environment.");
  if (env.NODE_ENV === "production") throw refuse();
  let target: URL;
  try { target = new URL(raw ?? ""); } catch { throw refuse(); }
  if (
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    !pattern.test(target.pathname) || target.hash ||
    [...target.searchParams].some(([key, value]) => key !== "schema" || value !== "public")
  ) throw refuse();
  return target.href;
}

export function requireVerificationDatabase(env: NodeJS.ProcessEnv = process.env) {
  if (env.CARRYLINK_DATABASE_MODE !== "verification") throw new Error("Database operation refused: verification mode is required.");
  return requireLocalTarget(env.DATABASE_URL, /^\/carrylink_verify_[a-z0-9_]+$/, env);
}

export function requireDraftDatabase(env: NodeJS.ProcessEnv = process.env) {
  return requireLocalTarget(env.CARRYLINK_DRAFT_DATABASE_URL, /^\/carrylink_drafts_[a-z0-9_]+$/, env);
}
