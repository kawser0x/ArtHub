import { applyLocalSchema } from "../src/db/local-schema.js";
import { seedDevelopment } from "../src/db/fixtures.js";
import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { databaseUrl, serverEnv } from "../src/config/env.js";
import { createDatabase } from "../src/db/prisma.js";

test("persistent mode requires a valid PostgreSQL database URL", () => {
  assert.throws(() => serverEnv({}), /DATABASE_URL is required/);
  for (const value of [
    " ",
    "bad",
    "mysql://localhost/test",
    "postgres://localhost/",
  ]) {
    assert.throws(() => databaseUrl(value), /DATABASE_URL/);
  }
});

test("Prisma and the SQL routes share a fresh PostgreSQL database", async (t) => {
  const pg = new PGlite();
  const server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1" });
  await server.start();
  const url = databaseUrl(
    "postgresql://postgres@" + server.getServerConn() + "/postgres",
  );
  const db = createDatabase(url);
  t.after(async () => {
    await db.close();
    await server.stop();
    await pg.close();
  });
  await applyLocalSchema(pg);
  await db.check();

  const prisma = db.prisma;
  await seedDevelopment(prisma);
  const initial = await prisma.artwork.findMany({ orderBy: { id: "asc" } });
  assert.equal(initial.length, 4);
  await seedDevelopment(prisma);
  assert.deepEqual(
    await prisma.artwork.findMany({ orderBy: { id: "asc" } }),
    initial,
  );
  assert.equal(await prisma.user.count(), 2);
  assert.equal(await prisma.upload.count(), 4);
  assert.equal(await prisma.favorite.count(), 1);
  const favorite = await prisma.favorite.findFirstOrThrow();
  assert.equal(favorite.artworkId, initial[0].id);
  const result = await db.pool.query(
    "SELECT price_cents FROM artworks WHERE id=$1",
    [favorite.artworkId],
  );
  assert.equal(result.rows[0].price_cents, 24000);
  await assert.rejects(
    db.pool.query("UPDATE artworks SET artist=$1 WHERE id=$2", [
      favorite.buyerId,
      favorite.artworkId,
    ]),
    { code: "23503" },
  );
});
