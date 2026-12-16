import { PGlite } from "@electric-sql/pglite";
import { applyLocalSchema } from "./db/local-schema.js";
import { createApp } from "./app.js";

const db = new PGlite();
await applyLocalSchema(db);
const artist = await db.query<{ id: string }>(
  "INSERT INTO users(email,name,role) VALUES ('studio@example.invalid','ArtHub Studio','artist') RETURNING id",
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
const app = createApp((sql, args) => db.query(sql, args));
app.listen(Number(process.env.PORT || 4000), "127.0.0.1", () =>
  console.log("ArtHub demo ready on loopback"),
);
