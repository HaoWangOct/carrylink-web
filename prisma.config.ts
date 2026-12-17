import "dotenv/config";

import { defineConfig } from "prisma/config";
import { requireVerificationDatabase } from "./scripts/database-target";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Postinstall generates the client from the schema without a database.
  // Validate targets for every command that may use the datasource.
  ...(process.argv[2] === "generate" ? {} : {
    datasource: { url: process.env.DATABASE_URL ? requireVerificationDatabase() : "" },
  }),
});
