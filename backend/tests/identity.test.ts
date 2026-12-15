import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { applyLocalSchema } from "../src/db/local-schema.js";
import { createDatabase } from "../src/db/prisma.js";
import { createIdentity } from "../src/auth/better-auth.js";
import { createApp } from "../src/app.js";

test("Better Auth sessions and JWTs expire and are revoked together", async (t) => {
  const pg = new PGlite();
  await applyLocalSchema(pg);
  const socket = new PGLiteSocketServer({
    db: pg,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 8,
  });
  await socket.start();
  const db = createDatabase(
    "postgresql://postgres@" + socket.getServerConn() + "/postgres",
  );
  const origin = "http://localhost:3000";
  let link = "";
  const identity = createIdentity(db.prisma, {
    baseURL: origin,
    secret: randomBytes(32).toString("hex"),
    sendLink: async (_, url) => {
      link = url;
    },
  });
  const server = createApp(
    (sql, args) => db.pool.query(sql, args),
    async () => {},
    "legacy",
    db.check,
    identity,
  ).listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await db.close();
    await socket.stop();
    await pg.close();
  });
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;
  const request = (
    path: string,
    headers: Record<string, string> = {},
    body?: unknown,
  ) =>
    fetch(base + "/api" + path, {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        ...headers,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
  const login = { email: "step4@example.org", password: "Test-login-123" };
  const signup = await request(
    "/auth/sign-up/email",
    {},
    { ...login, name: "Test Buyer" },
  );
  assert.equal(signup.status, 200);
  assert.equal((await request("/auth/sign-in/email", {}, login)).status, 403);
  const url = new URL(link);
  assert.equal(url.origin, origin);
  const verified = await fetch(base + url.pathname + url.search, {
    redirect: "manual",
  });
  assert(
    [200, 302].includes(verified.status),
    "email verification " + verified.status,
  );
  async function signIn() {
    const result = await request("/auth/sign-in/email", {}, login);
    assert.equal(result.status, 200);
    const cookie = result.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    assert(cookie);
    const issued = await request("/auth/token", { cookie });
    assert.equal(issued.status, 200);
    const { token } = (await issued.json()) as { token: string };
    const bearer = { authorization: "Bearer " + token };
    const profile = await request("/me", bearer);
    assert.equal(profile.status, 200);
    assert.equal(
      ((await profile.json()) as { email: string }).email,
      login.email,
    );
    assert.equal((await request("/me", { cookie })).status, 200);
    assert.equal(
      (await request("/me", { cookie, authorization: "Bearer invalid" }))
        .status,
      401,
    );
    return { cookie, bearer };
  }
  const first = await signIn();
  // Let the signed access token expire without expiring the session.
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 16 * 60 * 1000 });
  try {
    assert.equal((await request("/me", first.bearer)).status, 401);
    assert.equal((await request("/me", { cookie: first.cookie })).status, 200);
  } finally {
    t.mock.timers.reset();
  }
  assert.equal((await request("/me", first.bearer)).status, 200);
  const session = await db.prisma.session.findFirstOrThrow();
  assert(
    Math.abs(session.expiresAt.getTime() - Date.now() - 7 * 86400000) < 60000,
  );
  const logout = await request("/auth/sign-out", { cookie: first.cookie }, {});
  assert.equal(logout.status, 200);
  assert.equal(await db.prisma.session.count(), 0);
  assert.equal((await request("/me", first.bearer)).status, 401);
  assert.equal((await request("/me", { cookie: first.cookie })).status, 401);
  const second = await signIn();
  await db.prisma.session.updateMany({
    data: { expiresAt: new Date(Date.now() - 60000) },
  });
  assert.equal((await request("/me", second.bearer)).status, 401);
  assert.equal((await request("/me", { cookie: second.cookie })).status, 401);
  const third = await signIn();
  await db.prisma.session.deleteMany();
  assert.equal((await request("/me", third.bearer)).status, 401);
  assert.equal((await request("/me", { cookie: third.cookie })).status, 401);
});
