import { databaseUrl } from "../config/env.js";
import { createDatabase } from "./prisma.js";
import { seedDevelopment } from "./fixtures.js";

if (process.env.NODE_ENV === "production")
  throw new Error("Development fixtures are disabled in production.");
const db = createDatabase(databaseUrl(process.env.DATABASE_URL));
try {
  await seedDevelopment(db.prisma);
  console.log("ArtHub development fixtures ready.");
} finally {
  await db.close();
}
