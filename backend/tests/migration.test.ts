import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { applyLocalSchema } from "../src/db/local-schema.js";

test("prototype upgrade preserves identities, prices and favorites", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec(readFileSync("schema.sql", "utf8"));
  const {
    rows: [user],
  } = await pg.query<{ id: string }>(
    "INSERT INTO users(email,name,role,password_hash,verified_at) VALUES ('artist@example.invalid','Artist','artist','original',now()) RETURNING id",
  );
  const {
    rows: [art],
  } = await pg.query<{ id: string }>(
    "INSERT INTO artworks(artist,title,category,description,image_url,price_cents,stock,created_at) VALUES ($1,'Ocean','Print','','/art/coast.svg',1234,1,NULL) RETURNING id",
    [user.id],
  );
  await pg.query("INSERT INTO favorites VALUES ($1,$2)", [user.id, art.id]);
  await applyLocalSchema(pg, true);
  const result = await pg.query(
    "SELECT u.id, c.password, u.email_verified, a.id AS artwork, a.price_cents FROM users u JOIN accounts c ON c.user_id=u.id AND c.provider_id='credential' JOIN favorites f ON u.id=f.buyer JOIN artworks a ON a.id=f.artwork WHERE a.created_at IS NOT NULL",
  );
  assert.deepEqual(result.rows, [
    {
      id: user.id,
      password: null,
      email_verified: true,
      artwork: art.id,
      price_cents: 1234,
    },
  ]);
  await assert.rejects(
    pg.query("INSERT INTO favorites VALUES ($1,$2)", [user.id, art.id]),
    { code: "23505" },
  );
  await assert.rejects(
    pg.query(
      "INSERT INTO sessions(user_id,token,expires_at) VALUES(gen_random_uuid(),'missing',now())",
    ),
    { code: "23503" },
  );
  await assert.rejects(pg.query("UPDATE artworks SET price_cents=0"), {
    code: "23514",
  });
});
