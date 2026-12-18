import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { Pool } from "pg";
import { applyLocalSchema } from "../dist/src/db/local-schema.js";
import { createApp } from "../dist/src/app.js";
import { mongo, cleanup, indexComments } from "../dist/src/modules/comments.js";
test("purchase and author checks, outage and cleanup", async (t) => {
  const server = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION ?? "7.0.14" },
  });
  t.after(() => server.stop());
  const pg = new PGlite();
  await applyLocalSchema(pg);
  const socket = new PGLiteSocketServer({
    db: pg,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 8,
  });
  await socket.start();
  const pool = new Pool({
    connectionString:
      "postgresql://postgres@" + socket.getServerConn() + "/postgres",
  });
  const store = mongo(pool, {
    MONGODB_URI: server.getUri(),
    MONGODB_DB: "tests",
  });
  t.after(async () => {
    await store.client.close();
    await pool.end();
    await socket.stop();
    await pg.close();
  });
  assert.equal(await indexComments(store), "artworkId_1_createdAt_-1__id_-1");
  const q = (s, args) => pool.query(s, args);
  const {
    rows: [a, b, c],
  } = await q(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('A','a@test.org','buyer',true),('B','b@test.org','buyer',true),('C','c@test.org','artist',true) RETURNING id",
  );
  const {
    rows: [art],
  } = await q(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock) VALUES ($1,'Original','','Ink','url',2901,0) RETURNING id",
    [c.id],
  );
  const {
    rows: [order],
  } = await q(
    "INSERT INTO checkout_holds(buyer,artwork,request_key,amount,label,status) VALUES ($1,$2,'paidtest',2901,'Original','paid') RETURNING id",
    [a.id, art.id],
  );
  await q(
    "INSERT INTO purchases(id,buyer,artist,artwork,image_url,reserved_at,category) VALUES($1,$2,$3,$4,'url',now(),'Ink')",
    [order.id, a.id, c.id, art.id],
  );
  await q(
    "INSERT INTO payment_transactions(payment_id,buyer,purchase,amount,currency) VALUES('paid',$1,$2,2901,'usd')",
    [a.id, order.id],
  );
  let user = a.id;
  const api = createApp(
    q,
    undefined,
    { handler() {}, consumeLink() {}, resolve: async () => user },
    undefined,
    undefined,
    store,
  ).listen(0, "127.0.0.1");
  await once(api, "listening");
  t.after(() => {
    api.close();
  });
  const call = (path, method = "GET", body) =>
    fetch("http://127.0.0.1:" + api.address().port + "/api/" + path, {
      method,
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    });
  const path = "artworks/" + art.id + "/comments";
  assert.equal((await call(path, "POST", { body: "Great!" })).status, 201);
  const list = async () => (await (await call(path)).json()).items;
  const item = "comments/" + (await list())[0].id;
  user = b.id;
  assert.equal((await call(path, "POST", { body: "no" })).status, 403);
  assert.equal((await call(item, "PATCH", { body: "no" })).status, 404);
  assert.equal((await call(item, "DELETE")).status, 404);
  user = a.id;
  assert.equal((await call(item, "PATCH", { body: "updated" })).status, 204);
  assert.equal((await list())[0].body, "updated");
  assert.equal((await call(item, "DELETE")).status, 204);
  assert.equal((await call(path, "POST", { body: "again" })).status, 201);
  user = c.id;
  const collection = store.collection;
  store.collection = new Proxy(collection, {
    get() {
      throw Error("offline");
    },
  });
  assert.equal((await call("artworks/" + art.id, "DELETE")).status, 204);
  assert.equal((await call(path)).status, 404);
  await assert.rejects(cleanup(store));
  store.collection = collection;
  assert.equal(await collection.countDocuments(), 1);
  await cleanup(store);
  await cleanup(store);
  assert.equal(await collection.countDocuments(), 0);
  assert.equal((await q("SELECT * FROM comment_cleanup")).rowCount, 0);
  assert.equal((await (await call("me/sales")).json()).totalCents, 2901);
});
