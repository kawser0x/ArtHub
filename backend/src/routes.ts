import { adminRoutes } from "./modules/admin.js";
import { contactRoute, type ContactSender } from "./modules/contact.js";
import { commentRoutes, type Comments } from "./modules/comments.js";
import { reports } from "./modules/reports.js";
import type { Pool } from "pg";
import { paymentRoutes } from "./modules/payments/routes.js";
import type { Payments } from "./modules/payments/stripe.js";
import { Router, type RequestHandler } from "express";
import { createAuthorize } from "./middleware/authorize.js";
import { fail } from "./middleware/errors.js";
import { artworkRoutes } from "./modules/artworks/artworks.routes.js";
import { userRoutes } from "./modules/users/users.routes.js";
import { uploadRoutes } from "./modules/uploads/uploads.routes.js";
import type { ImageHost } from "./integrations/imgbb.js";
import type { Identity } from "./auth/better-auth.js";
import type { Role } from "./auth/roles.js";

export type Query = (
  sql: string,
  args?: unknown[],
) => Promise<{ rows: Record<string, unknown>[] }>;

export type Authorize = (...roles: Role[]) => RequestHandler;
export type Dependencies = {
  sendContact?: ContactSender;
  imageHost?: ImageHost;
  payments?: Payments;
  comments?: Comments;
  pool?: Pool;
  identity?: Identity;
  query: Query;
  checkDatabase: () => Promise<void>;
};
export function apiRouter(deps: Dependencies) {
  const app = Router();
  const authorize = createAuthorize(deps.query, deps.identity);
  app.get("/health", async (_, res) => {
    try {
      await deps.checkDatabase();
    } catch {
      return fail(res, "DATABASE_UNAVAILABLE");
    }
    res.json({ status: "ok" });
  });
  contactRoute(app, deps.sendContact);
  artworkRoutes(app, deps.query, authorize, deps.pool);
  uploadRoutes(app, deps.query, authorize, deps.imageHost);
  userRoutes(app, deps.query, authorize);
  paymentRoutes(app, authorize, deps.payments, deps.pool);
  adminRoutes(app, deps.query, authorize);
  reports(app, deps.query, authorize);
  commentRoutes(app, deps, authorize);
  return app;
}
