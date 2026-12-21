import { archive } from "../admin.js";
import type { Pool } from "pg";
import { atomic } from "../payments/ledger.js";
import { publications } from "./publications.js";
import { catalogRoutes } from "./catalog.js";
import type { Router } from "express";
import type { Query, Authorize } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import {
  requireJson,
  resourceId,
  listing,
  publication,
} from "../../middleware/validate.js";
export function artworkRoutes(
  app: Router,
  query: Query,
  authorize: Authorize,
  pool?: Pool,
) {
  catalogRoutes(app, query, authorize);
  const values = (a: ReturnType<typeof listing.parse>) => {
    return [
      a.title,
      a.category,
      a.description,
      a.uploadId,
      a.priceCents,
      a.stock,
    ];
  };
  app.post("/artworks", authorize("artist"), requireJson, async (req, res) => {
    const data = publication.parse(req.body);
    if (data.isPrint === false && data.stock > 1)
      return fail(res, "INVALID_INPUT");
    if (!pool) return fail(res, "DATABASE_UNAVAILABLE");
    const artist = res.locals.user.id;
    const result = await atomic(pool, async (db) => {
      // Serialize publications before counting so concurrent requests cannot claim the same slot.
      await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [artist]);
      const quota = await publications(
        (sql, args) => db.query(sql, args),
        artist,
      );
      if (!quota.remaining) return null;
      const created = await db.query(
        `INSERT INTO artworks(title,category,description,image_url,upload_id,price_cents,stock,artist,is_print)
       SELECT $1,$2,$3,url,id,$5,$6,owner_id,$8 FROM uploads
       WHERE id=$4 AND owner_id=$7 AND purpose='artwork' RETURNING *`,
        [...values(data), artist, data.isPrint ?? data.stock > 1],
      );
      if (created.rowCount)
        await db.query(
          "INSERT INTO publication_emails(artwork,recipient) VALUES ($1,'artist'),($1,'admin')",
          [created.rows[0].id],
        );
      return created;
    });
    if (!result) return fail(res, "PUBLICATION_LIMIT");
    const { rows } = result;
    if (!rows.length) return fail(res, "NOT_FOUND");
    res
      .location("/api/artworks/" + rows[0].id)
      .status(201)
      .json(rows[0]);
  });
  app.put(
    "/artworks/:id",
    authorize("artist"),
    requireJson,
    async (req, res) => {
      const { rows } = await query(
        `UPDATE artworks a SET title=$1,category=$2,description=$3,image_url=u.url,
         upload_id=u.id,price_cents=$5,stock=$6,updated_at=now() FROM uploads u
         WHERE a.held=0 AND NOT a.sold_original AND (a.is_print OR $6<=1) AND a.removed_at IS NULL AND a.artist=$7 AND a.id=$8 AND u.id=$4 AND u.owner_id=a.artist
         AND u.purpose='artwork' RETURNING a.*`,
        [
          ...values(listing.parse(req.body)),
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
      if (role === "admin") {
        if (!(await archive(query, resourceId.parse(req.params.id), id)))
          return fail(res, "NOT_FOUND");
        res.sendStatus(204);
        return;
      }
      const { rows } = await query(
        "UPDATE artworks SET removed_at=now(),updated_at=now() WHERE held=0 AND removed_at IS NULL AND id=$1 AND artist=$2 RETURNING id",
        [resourceId.parse(req.params.id), id],
      );
      if (rows.length) res.sendStatus(204);
      else fail(res, "NOT_FOUND");
    },
  );

  app.get("/favorites", authorize("buyer"), async (_, res) => {
    res.json(
      (
        await query(
          "SELECT a.* FROM artworks a JOIN favorites f ON f.artwork=a.id WHERE buyer=$1 AND a.removed_at IS NULL",
          [res.locals.user.id],
        )
      ).rows,
    );
  });
  app.put("/favorites/:id", authorize("buyer"), async (req, res) => {
    await query(
      "INSERT INTO favorites SELECT $1,id FROM artworks WHERE id=$2 AND removed_at IS NULL ON CONFLICT DO NOTHING",
      [res.locals.user.id, resourceId.parse(req.params.id)],
    );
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
