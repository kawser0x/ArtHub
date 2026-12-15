import express from "express";
import { randomUUID } from "node:crypto";
import { httpConfig } from "./config/http.js";
import { errors, notFound } from "./middleware/errors.js";
import { apiRouter, type Query } from "./routes.js";
import type { Identity } from "./auth/better-auth.js";

export function createApp(
  query: Query,
  send: (to: string, code: string) => Promise<void>,
  secret: string,
  checkDatabase = async () => {
    await query("SELECT 1");
  },
  identity?: Identity,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_, res, next) => {
    res.locals.requestId = randomUUID();
    res.set("X-Request-Id", res.locals.requestId);
    next();
  });
  if (identity) {
    // Better Auth consumes the original request stream, before express.json.
    app.all(
      /^\/api\/auth\/(sign-up\/email|sign-in\/email|verify-email|get-session|token|jwks|sign-out)\/?$/,
      identity.handler,
    );
  }
  app.use(
    "/api",
    express.json({ limit: httpConfig.bodyLimit, strict: false }),
    apiRouter({ query, send, secret, checkDatabase, identity }),
  );
  app.use(notFound);
  app.use(errors);
  return app;
}
