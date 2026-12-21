import type { Comments } from "./modules/comments.js";
import type { ContactSender } from "./modules/contact.js";
import type { Pool } from "pg";
import { webhook } from "./modules/payments/routes.js";
import type { Payments } from "./modules/payments/stripe.js";
import express from "express";
import type { ImageHost } from "./integrations/imgbb.js";
import { randomUUID } from "node:crypto";
import { httpConfig } from "./config/http.js";
import { errors, fail, notFound } from "./middleware/errors.js";
import { apiRouter, type Query } from "./routes.js";
import type { Identity } from "./auth/better-auth.js";
import { rateLimit } from "express-rate-limit";

export function createApp(
  query: Query,
  checkDatabase = async () => {
    await query("SELECT 1");
  },
  identity?: Identity,
  imageHost?: ImageHost,
  payments?: Payments,
  comments?: Comments,
  pool?: Pool,
  sendContact?: ContactSender,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_, res, next) => {
    res.locals.requestId = randomUUID();
    res.set("X-Request-Id", res.locals.requestId);
    next();
  });
  if (payments)
    app.post(
      "/api/webhooks/stripe",
      express.raw({ type: "application/json", limit: "1mb" }),
      webhook(payments),
    );
  if (identity) {
    // Better Auth consumes the original request stream, before express.json.
    if (identity.googleEnabled) {
      app.post("/api/auth/sign-in/social", identity.handler);
      app.get("/api/auth/callback/google", identity.handler);
    }
    app.get("/api/auth/verify-email", identity.consumeLink, identity.handler);
    app.get("/api/auth/verification-mode", (_, res) => {
      res
        .set("Cache-Control", "no-store")
        .json({ localInbox: identity.localInbox });
    });
    app.post(
      "/api/auth/verify-code",
      rateLimit({
        windowMs: httpConfig.authWindowMs,
        limit: 20,
        handler: (_, res) => fail(res, "RATE_LIMITED"),
      }),
      express.json({ limit: "2kb" }),
      (req, res, next) => identity.consumeCode(req, res, next),
    );
    app.post(
      ["/api/auth/send-verification-email", "/api/auth/request-password-reset"],
      rateLimit({
        windowMs: httpConfig.authWindowMs,
        limit: httpConfig.emailLimit,
        handler: (_, res) => fail(res, "RATE_LIMITED"),
      }),
      identity.handler,
    );
    app.post(
      "/api/auth/reset-password",
      rateLimit({
        windowMs: httpConfig.authWindowMs,
        limit: 20,
        handler: (_, res) => fail(res, "RATE_LIMITED"),
      }),
      express.json({ limit: "4kb" }),
      (req, res, next) => identity.resetPassword(req, res, next),
    );
    app.post(
      "/api/auth/change-password",
      rateLimit({
        windowMs: httpConfig.authWindowMs,
        limit: 10,
        handler: (_, res) => fail(res, "RATE_LIMITED"),
      }),
      identity.handler,
    );
    app.all(
      /^\/api\/auth\/(sign-up\/email|sign-in\/email|get-session|token|jwks|sign-out)\/?$/,
      identity.handler,
    );
  }
  app.use(
    "/api",
    express.json({ limit: httpConfig.bodyLimit, strict: false }),
    apiRouter({
      query,
      checkDatabase,
      identity,
      imageHost,
      payments,
      comments,
      pool,
      sendContact,
    }),
  );
  app.use(notFound);
  app.use(errors);
  return app;
}
