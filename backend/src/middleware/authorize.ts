import type { RequestHandler } from "express";
import type { Query } from "../routes.js";
import { fail } from "./errors.js";
import type { Identity } from "../auth/better-auth.js";
import { role, type Role } from "../auth/roles.js";
export function createAuthorize(query: Query, identity?: Identity) {
  const authorize =
    (...roles: Role[]): RequestHandler =>
    async (req, res, next) => {
      const id = await identity?.resolve(req);
      if (!id) return fail(res, "UNAUTHORIZED");
      const {
        rows: [user],
      } = await query(
        "SELECT id,email,name,role FROM users WHERE id=$1 AND email_verified=true",
        [id],
      );
      if (!user) {
        fail(res, "UNAUTHORIZED");
        return;
      }
      // Read permissions from the current database row, never a cached token claim.
      const current = role.safeParse(user.role);
      if (!current.success || (roles.length && !roles.includes(current.data))) {
        fail(res, "FORBIDDEN");
        return;
      }
      res.locals.user = user;
      next();
    };

  return authorize;
}
