import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  // Client generation and the demo must work without credentials.
  datasource: { url: process.env.DATABASE_URL },
});
