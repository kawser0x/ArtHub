import { Router, type RequestHandler } from "express";
import { createAuthorize } from "./middleware/authorize.js";
import { fail } from "./middleware/errors.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { artworkRoutes } from "./modules/artworks/artworks.routes.js";
import { userRoutes } from "./modules/users/users.routes.js";
import type { Identity } from "./auth/better-auth.js";
import type { Role } from "./auth/roles.js";

export type Query = (
  sql: string,
  args?: unknown[],
) => Promise<{ rows: Record<string, unknown>[] }>;

export type Authorize = (...roles: Role[]) => RequestHandler;
export type Dependencies = {
  identity?: Identity;
  query: Query;
  send: (to: string, code: string) => Promise<void>;
  secret: string;
  checkDatabase: () => Promise<void>;
};
export function apiRouter(deps: Dependencies) {
  const app = Router();
  const authorize = createAuthorize(deps.query, deps.secret, deps.identity);
  app.get("/health", async (_, res) => {
    try {
      await deps.checkDatabase();
    } catch {
      return fail(res, "DATABASE_UNAVAILABLE");
    }
    res.json({ status: "ok" });
  });
  authRoutes(app, deps);
  artworkRoutes(app, deps.query, authorize);
  userRoutes(app, deps.query, authorize);
  return app;
}
