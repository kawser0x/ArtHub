import type { Router } from "express";
import type { Query, Authorize } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import { resourceId, role, requireJson } from "../../middleware/validate.js";
export function userRoutes(app: Router, query: Query, authorize: Authorize) {
  app.get("/me", authorize(), (_, res) => {
    res.json(res.locals.user);
  });

  app.patch(
    "/users/:id/role",
    authorize("admin"),
    requireJson,
    async (req, res) => {
      const { rows } = await query(
        "UPDATE users SET role=$1 WHERE id=$2 AND verified_at IS NOT NULL AND id<>$3 RETURNING id,role",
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
