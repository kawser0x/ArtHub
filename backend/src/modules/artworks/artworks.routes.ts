import type { Router } from "express";
import type { Query, Authorize } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import {
  requireJson,
  resourceId,
  listing,
  catalog,
} from "../../middleware/validate.js";
export function artworkRoutes(app: Router, query: Query, authorize: Authorize) {
  app.get("/artworks", async (req, res) => {
    const { q, category, offset } = catalog.parse(req.query);
    res.json(
      (
        await query(
          `SELECT a.*,u.name AS artist_name FROM artworks a JOIN users u ON a.artist=u.id
WHERE title ILIKE '%'||$1||'%' AND ($2::text IS NULL OR category=$2) ORDER BY created_at DESC,a.id LIMIT 40 OFFSET $3`,
          [q, category ?? null, offset],
        )
      ).rows,
    );
  });
  app.get("/artworks/:id", async (req, res) => {
    const { rows } = await query("SELECT * FROM artworks WHERE id=$1", [
      resourceId.parse(req.params.id),
    ]);
    if (rows.length) res.json(rows[0]);
    else fail(res, "NOT_FOUND");
  });
  const values = (body: unknown) => {
    const a = listing.parse(body);
    return [
      a.title,
      a.category,
      a.description,
      a.imageUrl,
      a.priceCents,
      a.stock,
    ];
  };
  app.post("/artworks", authorize("artist"), requireJson, async (req, res) => {
    res
      .status(201)
      .json(
        (
          await query(
            "INSERT INTO artworks(title,category,description,image_url,price_cents,stock,artist) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
            [...values(req.body), res.locals.user.id],
          )
        ).rows[0],
      );
  });
  app.put(
    "/artworks/:id",
    authorize("artist"),
    requireJson,
    async (req, res) => {
      const { rows } = await query(
        "UPDATE artworks SET title=$1,category=$2,description=$3,image_url=$4,price_cents=$5,stock=$6 WHERE artist=$7 AND id=$8 RETURNING *",
        [
          ...values(req.body),
          res.locals.user.id,
          resourceId.parse(req.params.id),
        ],
      );
      if (rows.length) res.json(rows[0]);
      else fail(res, "NOT_FOUND");
    },
  );
  app.delete(
    "/artworks/:id",
    authorize("artist", "admin"),
    async (req, res) => {
      const { id, role } = res.locals.user;
      const { rows } = await query(
        "DELETE FROM artworks WHERE id=$1 AND (artist=$2 OR $3::boolean) RETURNING id",
        [resourceId.parse(req.params.id), id, role === "admin"],
      );
      if (rows.length) res.sendStatus(204);
      else fail(res, "NOT_FOUND");
    },
  );

  app.get("/favorites", authorize("buyer"), async (_, res) => {
    res.json(
      (
        await query(
          "SELECT a.* FROM artworks a JOIN favorites f ON f.artwork=a.id WHERE buyer=$1",
          [res.locals.user.id],
        )
      ).rows,
    );
  });
  app.put("/favorites/:id", authorize("buyer"), async (req, res) => {
    await query("INSERT INTO favorites VALUES($1,$2) ON CONFLICT DO NOTHING", [
      res.locals.user.id,
      resourceId.parse(req.params.id),
    ]);
    res.sendStatus(204);
  });
  app.delete("/favorites/:id", authorize("buyer"), async (req, res) => {
    await query("DELETE FROM favorites WHERE buyer=$1 AND artwork=$2", [
      res.locals.user.id,
      resourceId.parse(req.params.id),
    ]);
    res.sendStatus(204);
  });
}
