import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { seed: "node --env-file-if-exists=.env dist/src/db/seed.js" },
  // Client generation and the demo must work without credentials.
  datasource: { url: process.env.DATABASE_URL },
});
