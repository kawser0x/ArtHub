import express from "express";
import { randomUUID } from "node:crypto";
import { httpConfig } from "./config/http.js";
import { errors, notFound } from "./middleware/errors.js";
import { apiRouter, type Query } from "./routes.js";

export function createApp(
  query: Query,
  send: (to: string, code: string) => Promise<void>,
  secret: string,
  checkDatabase = async () => {
    await query("SELECT 1");
  },
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_, res, next) => {
    res.locals.requestId = randomUUID();
    res.set("X-Request-Id", res.locals.requestId);
    next();
  });
  app.use(
    "/api",
    express.json({ limit: httpConfig.bodyLimit, strict: false }),
    apiRouter({ query, send, secret, checkDatabase }),
  );
  app.use(notFound);
  app.use(errors);
  return app;
}
