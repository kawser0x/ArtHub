import type { Router } from "express";
import { z } from "zod";
import type { Authorize, Query } from "../routes.js";
import { requireJson, resourceId } from "../middleware/validate.js";
import { role } from "../auth/roles.js";
import { fail } from "../middleware/errors.js";

const filters = z
  .object({
    q: z.string().trim().max(120).default(""),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    kind: z.enum(["artwork", "subscription", "pack"]).optional(),
    role: role.optional(),
    refund: z.enum(["succeeded", "failed", "pending"]).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to);
const lists = {
  users: `SELECT id,name,email,role,email_verified,created_at FROM users WHERE strpos(lower(name||' '||email),lower($1))>0 AND ($3::text IS NULL OR role=$3) ORDER BY created_at DESC,id`,
  artworks: `SELECT a.id,a.title,u.name,a.price_cents,a.held,a.stock,a.is_print,a.image_url FROM artworks a JOIN users u ON a.artist=u.id WHERE a.removed_at IS NULL AND strpos(lower(a.title||' '||u.name),lower($1))>0 ORDER BY a.created_at DESC,a.id`,
  audit: `SELECT a.id,u.email AS actor,a.action,a.target,a.previous,a.current_value,a.created_at FROM admin_audit a JOIN users u ON a.actor=u.id WHERE strpos(lower(u.email||' '||a.target::text),lower($1))>0 ORDER BY a.created_at DESC,a.id`,
  transactions: `SELECT t.payment_id AS id,t.purchase,r.status AS refund,t.created_at,t.amount,u.name,CASE WHEN t.pack_order IS NOT NULL THEN 'pack' WHEN t.purchase IS NULL THEN 'subscription' ELSE 'artwork' END AS kind,h.label AS title
 FROM payment_transactions t JOIN users u ON u.id=t.buyer LEFT JOIN checkout_holds h ON h.id=coalesce(t.purchase,t.pack_order)
 LEFT JOIN artwork_refunds r ON r.purchase=t.purchase
 WHERE strpos(lower(t.payment_id||' '||u.name||' '||coalesce(h.label,'')),lower($1))>0
 AND ($6::text IS NULL OR r.status=$6)
 AND ($3::text IS NULL OR $3=CASE WHEN t.pack_order IS NOT NULL THEN 'pack' WHEN t.purchase IS NULL THEN 'subscription' ELSE 'artwork' END)
 AND ($4::date IS NULL OR t.created_at>=($4::date::timestamp AT TIME ZONE 'UTC'))
 AND ($5::date IS NULL OR t.created_at<(($5::date+1)::timestamp AT TIME ZONE 'UTC'))
 ORDER BY t.created_at DESC,t.payment_id`,
};
// Lock both accounts in the same order before rechecking the acting admin.
const changeRole = `WITH locked AS MATERIALIZED (
 SELECT id,role FROM users WHERE id IN ($2,$3) AND email_verified ORDER BY id FOR UPDATE
), changed AS (
 UPDATE users u SET role=$1,updated_at=now() FROM locked old
 WHERE u.id=$2 AND old.id=u.id AND u.id<>$3 AND old.role<>$1
 AND EXISTS(SELECT 1 FROM locked WHERE id=$3 AND role='admin')
 RETURNING u.id,u.role,old.role AS previous
), recorded AS (
 INSERT INTO admin_audit(actor,action,target,previous,current_value)
 SELECT $3,'role',id,previous,role FROM changed
) SELECT id,role FROM changed`;

export function adminRoutes(app: Router, query: Query, authorize: Authorize) {
  const admin = authorize("admin");
  app.patch(
    ["/users/:id/role", "/admin/users/:id/role"],
    admin,
    requireJson,
    async (req, res) => {
      const body = z.strictObject({ role }).parse(req.body);
      const { rows } = await query(changeRole, [
        body.role,
        resourceId.parse(req.params.id),
        res.locals.user.id,
      ]);
      if (!rows.length) return fail(res, "NOT_FOUND");
      res.json(rows[0]);
    },
  );
  app.delete("/admin/artworks/:id", admin, async (req, res) => {
    if (
      !(await archive(
        query,
        resourceId.parse(req.params.id),
        res.locals.user.id,
      ))
    )
      return fail(res, "NOT_FOUND");
    res.sendStatus(204);
  });
  for (const name of Object.keys(lists) as (keyof typeof lists)[]) {
    app.get("/admin/" + name, admin, async (req, res) => {
      const { page, q, kind, from, to, role, refund } = filters.parse(
        req.query,
      );
      const args: unknown[] = [q, (page - 1) * 20];
      if (name === "users") args.push(role ?? null);
      if (name === "transactions")
        args.push(kind ?? null, from ?? null, to ?? null, refund ?? null);
      const { rows } = await query(lists[name] + " LIMIT 21 OFFSET $2", args);
      res.set("Cache-Control", "private, no-store").json({
        items: rows.slice(0, 20),
        more: rows.length > 20,
        viewer: res.locals.user.id,
      });
    });
  }
  app.get("/admin/analytics", admin, async (_, res) => {
    const { rows } = await query(`WITH paid AS (
 SELECT p.id,p.category,t.amount,to_char(t.created_at AT TIME ZONE 'UTC','YYYY-MM') AS month
 FROM purchases p JOIN payment_transactions t ON t.purchase=p.id JOIN checkout_holds h ON h.id=p.id AND h.status='paid'
 ) SELECT (SELECT count(*)::int FROM users) AS users,(SELECT count(*)::int FROM users WHERE role='artist') AS artists,
 (SELECT count(*)::int FROM paid) AS sold,
 (SELECT coalesce(sum(t.amount),0)::float8 FROM payment_transactions t LEFT JOIN checkout_holds h ON h.id=t.purchase WHERE h.status IS DISTINCT FROM 'refunded') AS revenue,
 (SELECT coalesce(sum(amount),0)::float8 FROM paid) AS artwork,
 (SELECT coalesce(sum(amount),0)::float8 FROM payment_transactions WHERE pack_order IS NOT NULL) AS packs,
 coalesce((SELECT json_agg(r ORDER BY label) FROM (SELECT month AS label,count(*) AS units,sum(amount) AS cents FROM paid GROUP BY month) r),'[]') AS months,
 coalesce((SELECT json_agg(r ORDER BY units DESC,label) FROM (SELECT category AS label,count(*) AS units,sum(amount) AS cents FROM paid GROUP BY category) r),'[]') AS categories`);
    res.set("Cache-Control", "private, no-store").json(rows[0]);
  });
}
export async function archive(query: Query, id: string, actor: string) {
  const { rows } = await query(
    `WITH removed AS (
 UPDATE artworks SET removed_at=now(),updated_at=now() WHERE id=$1 AND held=0 AND removed_at IS NULL
 AND EXISTS(SELECT 1 FROM users WHERE id=$2 AND role='admin' AND email_verified FOR SHARE)
 RETURNING id,title), notified AS (
 INSERT INTO publication_emails(artwork,recipient,event)
 SELECT id,'artist','archived' FROM removed
 )
 INSERT INTO admin_audit(actor,action,target,previous,current_value)
 SELECT $2,'archive',id,title,'Archived' FROM removed RETURNING target`,
    [id, actor],
  );
  return rows.length > 0;
}
