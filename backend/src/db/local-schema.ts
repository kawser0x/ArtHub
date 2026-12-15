import { readFileSync, readdirSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";

// Disposable databases only. Persistent databases use prisma migrate deploy.
export async function applyLocalSchema(db: PGlite, baselineApplied = false) {
  const dir = "prisma/migrations";
  for (const entry of readdirSync(dir).sort()) {
    if (!/^\d+_/.test(entry)) continue;
    if (baselineApplied && entry === "0001_prototype") continue;
    await db.exec(readFileSync(dir + "/" + entry + "/migration.sql", "utf8"));
  }
}
