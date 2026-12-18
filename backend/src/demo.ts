import { PGlite } from "@electric-sql/pglite";
import { applyLocalSchema } from "./db/local-schema.js";
import { createApp } from "./app.js";

const db = new PGlite();
await applyLocalSchema(db);
import { studios, artworks } from "./db/collection.js";
for (const u of studios)
  await db.query(
    "INSERT INTO users(id,email,name,role) VALUES ($1,$2,$3,'artist')",
    [u.id, u.email, u.name],
  );
for (const a of artworks)
  await db.query(
    "INSERT INTO artworks(id,artist,title,category,description,image_url,price_cents,stock,seeded_sales,is_print) VALUES ($1,$2,$3,$4,$3,$5,$6,1,$7,true)",
    [
      a.id,
      a.artistId,
      a.title,
      a.category,
      a.imageUrl,
      a.priceCents,
      a.seededSales,
    ],
  );
const app = createApp((sql, args) => db.query(sql, args));
app.listen(Number(process.env.PORT || 4000), "127.0.0.1", () =>
  console.log("ArtHub demo ready on loopback"),
);
