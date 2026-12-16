import type { Router } from "express";
import { z } from "zod";
import type { Query, Authorize } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import { resourceId, requireJson } from "../../middleware/validate.js";
import { role } from "../../auth/roles.js";

const profileUpdate = z
  .strictObject({
    name: z.string().trim().min(1).max(120).optional(),
    avatarUploadId: resourceId.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

export function userRoutes(app: Router, query: Query, authorize: Authorize) {
  app.get("/me", authorize(), async (_, res) => {
    const { rows } = await query(
      `SELECT id, name, email, role, image, EXISTS (
        SELECT 1 FROM accounts WHERE user_id=users.id AND provider_id='credential'
        AND password IS NOT NULL
      ) AS "hasPassword" FROM users WHERE id=$1 AND email_verified=true`,
      [res.locals.user.id],
    );
    if (!rows.length) return fail(res, "UNAUTHORIZED");
    res.set("Cache-Control", "private, no-store").json(rows[0]);
  });

  app.patch("/me", authorize(), requireJson, async (req, res) => {
    const { name, avatarUploadId } = profileUpdate.parse(req.body);
    // An omitted avatar keeps the current image. Explicit null removes it.
    const { rows } = await query(
      `WITH avatar AS (
         SELECT url FROM uploads WHERE id=$3::uuid AND owner_id=$1 AND purpose='avatar'
       )
       UPDATE users SET name=COALESCE($2,name),
         image=CASE WHEN $4::boolean THEN (SELECT url FROM avatar) ELSE image END,
         updated_at=now()
       WHERE id=$1 AND email_verified=true AND ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM avatar))
       RETURNING name,image`,
      [
        res.locals.user.id,
        name ?? null,
        avatarUploadId ?? null,
        avatarUploadId !== undefined,
      ],
    );
    if (!rows.length) return fail(res, "NOT_FOUND");
    res.set("Cache-Control", "private, no-store").json(rows[0]);
  });

  app.patch(
    "/users/:id/role",
    authorize("admin"),
    requireJson,
    async (req, res) => {
      const { rows } = await query(
        "UPDATE users SET role=$1, updated_at=now() WHERE id=$2 AND email_verified=true AND id<>$3 RETURNING id,role",
        [
          role.parse(req.body?.role),
          resourceId.parse(req.params.id),
          res.locals.user.id,
        ],
      );
      if (rows.length) res.json(rows[0]);
      else fail(res, "NOT_FOUND");
    },
  );
}
