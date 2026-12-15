import type { RequestHandler } from "express";
import type { Query } from "../routes.js";
import jwt from "jsonwebtoken";
import { fail } from "./errors.js";
import type { Identity } from "../auth/better-auth.js";
import { role, type Role } from "../auth/roles.js";
export function createAuthorize(
  query: Query,
  secret: string,
  identity?: Identity,
) {
  const authorize =
    (...roles: Role[]): RequestHandler =>
    async (req, res, next) => {
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      // Legacy HS256 tokens are scoped to the original code-based accounts.
      const legacy =
        token && jwt.decode(token, { complete: true })?.header.alg === "HS256";
      let id;
      if (legacy) {
        try {
          id = jwt.verify(token, secret, { algorithms: ["HS256"] }).sub;
        } catch {
          fail(res, "UNAUTHORIZED");
          return;
        }
      } else {
        id = await identity?.resolve(req);
      }
      if (!id) return fail(res, "UNAUTHORIZED");
      const {
        rows: [user],
      } = await query(
        legacy
          ? "SELECT id,email,name,role FROM users WHERE id=$1 AND verified_at IS NOT NULL AND password_hash IS NOT NULL"
          : "SELECT id,email,name,role FROM users WHERE id=$1 AND email_verified=true",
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
