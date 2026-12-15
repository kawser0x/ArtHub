import { databaseUrl } from "../config/env.js";
import { createDatabase } from "./prisma.js";

const db = createDatabase(databaseUrl(process.env.DATABASE_URL));
try {
  await db.check();
  console.log("Prisma connected to PostgreSQL.");
} finally {
  await db.close();
}
