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
  const server = new PGLiteSocketServer({
    db: pg,
    maxConnections: 8,
    port: 0,
    host: "127.0.0.1",
  });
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
  assert.equal(initial.length, 6);
  await seedDevelopment(prisma);
  assert.deepEqual(
    await prisma.artwork.findMany({ orderBy: { id: "asc" } }),
    initial,
  );
  assert.equal(await prisma.user.count(), 4);
  assert.equal(await prisma.upload.count(), 6);
  assert.equal(await prisma.favorite.count(), 1);
  const { createApp } = await import("../src/app.js");
  const apiServer = createApp((sql, args) => db.pool.query(sql, args)).listen(
    0,
    "127.0.0.1",
  );
  await new Promise<void>((resolve) => apiServer.once("listening", resolve));
  t.after(() => {
    apiServer.close();
  });
  const addr = apiServer.address();
  assert(addr && typeof addr === "object");
  const get = (path: string) =>
    fetch("http://127.0.0.1:" + addr.port + "/api/" + path);
  const discovery = await (await get("discovery")).json();
  assert.deepEqual(
    discovery.artists.map((a: { sales: number }) => a.sales),
    [],
  );
  assert.equal(discovery.featured.length, 6);
  const artist = await (await get("artists/" + initial[0].artistId)).json();
  assert.deepEqual(Object.keys(artist).sort(), ["id", "image", "name"]);
  const profile = await (await get("artists/" + artist.id + "?include=portfolio")).json();
  const works = initial.filter((a) => a.artistId === artist.id);
  assert.equal(profile.works, works.length);
  assert.equal(profile.available, works.filter((a) => a.stock > a.held).length);
  assert.deepEqual(profile.categories, [...new Set(works.map((a) => a.category))].sort());
  await pg.query(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock) SELECT $1,'Series '||n,'','Ink','/art/tide.svg',n,1 FROM generate_series(1,7) n",
    [artist.id],
  );
  const first = await (await get("artworks?page=1&sort=price_asc")).json();
  const second = await (await get("artworks?page=2&sort=price_asc")).json();
  assert.equal(first.total, 13);
  assert.equal(first.items.length, 12);
  assert.equal(first.items[0].price_cents, 1);
  assert.equal(second.items.length, 1);
  assert.equal(second.items[0].price_cents, 32000);
  assert.equal((await get("artworks?minPrice=5&maxPrice=2")).status, 400);
  assert.equal(
    (
      await (
        await get("artworks?q=studio&category=Ink&minPrice=3&maxPrice=6&page=1")
      ).json()
    ).total,
    4,
  );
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
