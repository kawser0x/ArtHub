import { databaseUrl } from "../config/env.js";
import { createDatabase } from "./prisma.js";
import { provisionFirstAdmin } from "./first-admin.js";

const email = process.argv[2];
if (!email || process.argv.length !== 3) {
  throw new Error("Usage: npm run admin:first -- <verified-email>");
}
const db = createDatabase(databaseUrl(process.env.DATABASE_URL));
try {
  const admin = await provisionFirstAdmin(db.prisma, email);
  console.log("First admin account promoted", admin.id);
} finally {
  await db.close();
}
