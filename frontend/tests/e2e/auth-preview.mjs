// Requires both builds and Chrome. This test starts its own Next.js preview.
// Signup requests go only to the disposable test API. No SMTP or persistent data.

import { once } from "node:events";
import { createServer } from "node:http";
import next from "next";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createApp } from "../../../backend/dist/src/app.js";
import { applyLocalSchema } from "../../../backend/dist/src/db/local-schema.js";
import { createDatabase } from "../../../backend/dist/src/db/prisma.js";
import { createIdentity } from "../../../backend/dist/src/auth/better-auth.js";

const backend = new URL("../../../backend/", import.meta.url);
const load = createRequire(new URL("package.json", backend));
const { PGlite } = load("@electric-sql/pglite");
const { PGLiteSocketServer } = load("@electric-sql/pglite-socket");

export async function authPreview(
  t,
  google,
  imageHost,
  createPayments,
  sendContact,
) {
  const web = createServer();
  web.listen(0, "127.0.0.1");
  await once(web, "listening");
  const origin = "http://127.0.0.1:" + web.address().port;
  t.after(() => {
    web.close();
    web.closeAllConnections();
  });
  const pg = new PGlite();
  const socket = new PGLiteSocketServer({
    db: pg,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 8,
  });
  const cwd = process.cwd();
  try {
    process.chdir(fileURLToPath(backend));
    await applyLocalSchema(pg);
  } finally {
    process.chdir(cwd);
  }
  await socket.start();
  const db = createDatabase(
    "postgresql://postgres@" + socket.getServerConn() + "/postgres",
  );
  const inbox = new Map();
  const verificationCodes = new Map();
  const resetCodes = new Map();
  const identity = createIdentity(db.prisma, {
    baseURL: origin,
    google,
    secret: randomBytes(32).toString("hex"),
    sendLink: async (email, url, code) => {
      inbox.set(email, url);
      verificationCodes.set(email, code);
    },
    sendReset: async (email, token) => {
      resetCodes.set(email, token);
    },
  });
  const apiApp = createApp(
    (sql, args) => db.pool.query(sql, args),
    db.check,
    identity,
    imageHost,
    createPayments?.(db.pool, origin),
    undefined,
    db.pool,
    sendContact,
  );
  const server = apiApp.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await db.close();
    await socket.stop();
    await pg.close();
  });
  await once(server, "listening");
  const api = "http://127.0.0.1:" + server.address().port;
  process.env.API_ORIGIN = api;
  const preview = next({
    dev: false,
    hostname: "127.0.0.1",
    port: web.address().port,
  });
  await preview.prepare();
  const handle = preview.getRequestHandler();
  // Route browser API requests to the disposable app, preserving cookies and origin.
  web.on("request", (req, res) => {
    if (
      req.url.startsWith("/api/") &&
      !req.url.startsWith("/api/auth/verify-email")
    )
      return apiApp(req, res);
    return handle(req, res);
  });
  t.after(() => preview.close());
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  t.after(() => browser.close());
  return { browser, origin, db, inbox, verificationCodes, resetCodes, api };
}
