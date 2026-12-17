import { config } from "dotenv";
import { defineConfig } from "prisma/config";
import { requireDraftDatabase } from "./scripts/database-target";

config({ path: [".env.local", ".env"], quiet: true });
if (process.argv[2] !== "migrate" || process.argv[3] !== "deploy") {
  throw new Error("Personal draft development database supports migrate deploy only.");
}
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: requireDraftDatabase() },
});
