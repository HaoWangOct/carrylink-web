# Local PostgreSQL development

## Docker Compose (preferred)

Prerequisites: Docker with Compose and the repository's supported Node version.

1. Copy `.env.example` to `.env` and replace `POSTGRES_PASSWORD` and the password in `DATABASE_URL` with the same local-only password (URL-encode special characters in the URL). Keep the disposable database name `carrylink_verify_20260912` and `CARRYLINK_DATABASE_MODE=verification`. Never commit `.env`.
2. Install packages: `npm ci`.
3. Start PostgreSQL: `npm run db:start`.
4. Confirm health: `docker compose ps`.
5. Apply migrations: `npm run db:migrate:deploy`.
6. Seed: `npm run db:seed`.
7. Verify: `npm run db:check`.
8. With `CARRYLINK_DATABASE_DEMO=enabled`, run the app: `npm run dev`, then open `http://127.0.0.1:3000/database-trips`.

Operations:

- Logs: `npm run db:logs`
- Stop while retaining data: `npm run db:stop`
- Reset schema (destructive, verification database only): `npm run db:reset`, then explicitly `npm run db:seed`. Prisma 7 does not seed automatically on reset.
- Remove the local named volume (destructive): verify the Compose project name, then run `docker compose down --volumes`. This cannot be undone.

The named Docker volume lives outside the Git repository. The port binds only to loopback and is configurable with `POSTGRES_PORT`.

Changing `POSTGRES_PORT` also requires updating the port in `DATABASE_URL`.

## Safety rule and fixture ownership

Prisma CLI configuration, seed, and all verification scripts share `scripts/database-target.ts`. Before connecting with a configured URL they require all of:

- `CARRYLINK_DATABASE_MODE=verification` and `NODE_ENV` other than `production`.
- `postgres:` or `postgresql:` URL with hostname exactly `localhost`, `127.0.0.1`, or `[::1]`.
- Database path matching `/carrylink_verify_[a-z0-9_]+`; normal development names and arbitrary database names are refused.
- No URL fragment or query options except `schema=public`. Alternate-host/connection-option query parameters are refused.

Failure does not print the connection URL. Generation/typechecking without a URL remains possible; data commands still require a URL. The Prisma CLI guard also covers migration reset, and Prisma's separate AI-reset consent safeguard remains active. These are accidental-target defenses, not protection against an intentionally reconfigured local port tunnel or edited tooling. No production migration workflow is supplied.

**All application records in a verification database are disposable fictional fixtures.** `db:seed` deletes the 18 application tables' rows in foreign-key order and reconstructs the fixture graph inside one transaction; migration history/schema are retained. Additional random-ID reservations and other local edits are deliberately removed. On failure the deletion and reconstruction roll back together. IDs, fixture values and relationships are deterministic; timestamps are regenerated. This is not a preservation/import command. Never put user data here. Run fixtures without concurrent application writers.

`db:check` is a mutating fixture test: it creates/deletes reservations and restores fixture counters. Run it after seeding only in this isolated database. `db:check:corrections` additionally replaces the whole fixture graph several times, creates a random-ID reservation to exercise reseeding, and tests quote writes in rolled-back transactions. It also tests refusal at actual seed/check/reset entry points using unsafe URL strings; the guard rejects them before any database connection. It does not execute a successful reset.

Commands after starting the dedicated database:

```sh
npm run db:migrate:deploy
npm run db:seed
npm run db:check:corrections
npm run db:check
npm run db:check:concurrency
```

Use an otherwise idle verification database. The concurrency test holds capacity rows until PostgreSQL reports all writers waiting on locks. It needs at least eight free connections and visibility into its own sessions in `pg_stat_activity`. It checks weight, volume, exact fits, competing reservations, stale versions, expiry during a lock wait, closed capacity and composite foreign keys. A separate SQL connection compares stored UTC instants, counters, linked orders and participants. Cleanup targets only the generated scenarios. These are correctness checks, not throughput estimates.

[Private drafts](private-accounts.md) have a separate target and migration command. Never run fixture replacements against a retained draft store.

## Native PostgreSQL fallback

If Docker is unavailable, install PostgreSQL 17 manually using your operating system's trusted package manager; this repository does not install system software. Start the local server, create the user/database named in your private `.env`, set `DATABASE_URL` and `CARRYLINK_DATABASE_MODE=verification`, then use the commands above. Use `pg_isready -h 127.0.0.1 -p "$POSTGRES_PORT" -d "$POSTGRES_DB" -U "$POSTGRES_USER"` to check readiness after explicitly exporting these non-secret variables; `.env` is not automatically exported by your shell.

For deterministic reset verification, run `npm run db:reset`, then run `npm run db:seed` twice and `npm run db:check`; counts and IDs must remain unchanged. `prisma migrate deploy` is safe to rerun and applies only unapplied committed migrations.

## Implementation-machine note

Docker was unavailable on 2026-09-12. After explicit user approval, PostgreSQL 17.11 was installed through Homebrew. After separate explicit destructive-reset consent, the migration, repeat deploy, repeat seed, reset/recreate, query, constraint, transaction/rollback, and server-rendered read checks passed against the dedicated `carrylink_verify_20260912` database. No production connection was used.
