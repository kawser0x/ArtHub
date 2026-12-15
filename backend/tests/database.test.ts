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
  await db.check();
  await db.pool.query("CREATE TABLE connection_probe (id integer primary key)");
  await db.prisma.$executeRaw`INSERT INTO connection_probe VALUES (1)`;
  assert.deepEqual(
    (await db.pool.query("SELECT id FROM connection_probe")).rows,
    [{ id: 1 }],
  );
});
