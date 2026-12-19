import type { Router } from "express";
import type { Query, Authorize } from "../../routes.js";
import { catalog, resourceId } from "../../middleware/validate.js";
import { fail } from "../../middleware/errors.js";

const fields =
  "a.id,a.artist,a.title,a.description,a.category,a.price_cents,a.stock,a.is_print,a.image_url,a.created_at,u.name AS artist_name";
const source =
  " FROM artworks a JOIN users u ON u.id=a.artist WHERE a.removed_at IS NULL";
const newest = "a.created_at DESC,a.id";

export function catalogRoutes(app: Router, query: Query, authorize: Authorize) {
  app.get("/artworks", async (req, res) => {
    const { q, category, artist, minPrice, maxPrice, sort, page, offset } =
      catalog.parse(req.query);
    const order =
      sort === "price_asc"
        ? "a.price_cents,"
        : sort === "price_desc"
          ? "a.price_cents DESC,"
          : "";
    const where =
      source +
      " AND (strpos(lower(a.title),lower($1))>0 OR strpos(lower(u.name),lower($1))>0) AND ($2::text IS NULL OR a.category=$2) AND a.price_cents BETWEEN $3 AND $4 AND ($5::uuid IS NULL OR a.artist=$5)";
    const { rows } = await query(
      "WITH matches AS (SELECT " +
        fields +
        where +
        "), slice AS (SELECT * FROM matches a ORDER BY " +
        order +
        newest +
        " LIMIT 12 OFFSET $6) SELECT (SELECT count(*)::int FROM matches) AS total, COALESCE((SELECT json_agg(a ORDER BY " +
        order +
        newest +
        ") FROM slice a),'[]') AS items",
      [
        q,
        category ?? null,
        minPrice,
        maxPrice,
        artist ?? null,
        page ? (page - 1) * 12 : offset,
      ],
    );
    const result = rows[0] ?? { total: 0, items: [] };
    res
      .set("X-Total-Count", String(result.total))
      .json(page ? { ...result, page, pageSize: 12 } : result.items);
  });
  app.get("/me/artworks", authorize("artist"), async (_, res) => {
    res
      .set("Cache-Control", "private, no-store")
      .json(
        (
          await query(
            "SELECT " +
              fields +
              ",a.upload_id,a.held,a.sold_original" +
              source +
              " AND a.artist=$1 ORDER BY " +
              newest,
            [res.locals.user.id],
          )
        ).rows,
      );
  });
  app.get("/artworks/:id", async (req, res) => {
    const { rows } = await query("SELECT " + fields + source + " AND a.id=$1", [
      resourceId.parse(req.params.id),
    ]);
    if (!rows.length) return fail(res, "NOT_FOUND");
    res.json(rows[0]);
  });
  app.get("/artists/:id", async (req, res) => {
    const { rows } = await query(
      "SELECT id,name,image FROM users WHERE id=$1 AND role='artist' AND EXISTS (SELECT 1 FROM artworks WHERE artist=users.id AND removed_at IS NULL)",
      [resourceId.parse(req.params.id)],
    );
    if (!rows.length) return fail(res, "NOT_FOUND");
    res.json(rows[0]);
  });
  app.get("/discovery", async (_, res) => {
    const { rows } = await query(`
 SELECT
 COALESCE((SELECT json_agg(f) FROM (SELECT ${fields} ${source} ORDER BY ${newest} LIMIT 6) f),'[]') AS featured,
 COALESCE((SELECT json_agg(r) FROM (SELECT u.id,u.name,count(*)::int AS sales FROM purchases p JOIN payment_transactions t ON t.purchase=p.id JOIN checkout_holds h ON h.id=p.id AND h.status='paid' JOIN users u ON u.id=p.artist WHERE u.role='artist' AND EXISTS(SELECT 1 FROM artworks a WHERE a.artist=u.id AND a.removed_at IS NULL) GROUP BY u.id ORDER BY sales DESC,u.id LIMIT 3) r),'[]') AS artists,
 ARRAY(SELECT DISTINCT category FROM artworks WHERE removed_at IS NULL ORDER BY category) AS categories`);
    res.json(rows[0]);
  });
}
