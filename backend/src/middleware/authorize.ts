import type { RequestHandler } from "express";
import type { Query } from "../routes.js";
import jwt from "jsonwebtoken";
import { fail } from "./errors.js";
export function createAuthorize(query: Query, secret: string) {
  const authorize =
    (...roles: string[]): RequestHandler =>
    async (req, res, next) => {
      let id;
      try {
        id = jwt.verify(
          req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] ?? "",
          secret,
          { algorithms: ["HS256"] },
        ).sub;
      } catch {
        fail(res, "UNAUTHORIZED");
        return;
      }
      const {
        rows: [user],
      } = await query(
        "SELECT id,email,name,role FROM users WHERE id=$1 AND verified_at IS NOT NULL",
        [id],
      );
      if (!user) {
        fail(res, "UNAUTHORIZED");
        return;
      }
      if (roles.length && !roles.includes(String(user.role))) {
        fail(res, "FORBIDDEN");
        return;
      }
      res.locals.user = user;
      next();
    };

  return authorize;
}
