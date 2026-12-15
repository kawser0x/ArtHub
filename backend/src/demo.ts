import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createApp } from "./app.js";

const db = new PGlite();
await db.exec(readFileSync("schema.sql", "utf8"));
const artist = await db.query<{ id: string }>(
  "INSERT INTO users(email,name,role,password_hash) VALUES ('studio@example.invalid','ArtHub Studio','artist','') RETURNING id",
);
for (const [title, image, price] of [
  ["Saltwater", "coast", 24000],
  ["Orchard", "orchard", 32000],
  ["The crossing", "crossing", 18500],
  ["Evening tide", "tide", 27500],
]) {
  await db.query(
    "INSERT INTO artworks(artist,title,category,description,image_url,price_cents,stock) VALUES ($1,$2,'Digital print',$2,$3,$4,1)",
    [artist.rows[0].id, title, "/art/" + image + ".svg", price],
  );
}
const app = createApp(
  (sql, args) => db.query(sql, args),
  async () => {
    throw new Error("Email disabled in demo");
  },
  randomBytes(32).toString("hex"),
);
app.listen(Number(process.env.PORT || 4000), "127.0.0.1", () =>
  console.log("ArtHub demo ready on loopback"),
);
