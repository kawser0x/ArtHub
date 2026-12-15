import test, { type TestContext } from "node:test";
import { provisionFirstAdmin } from "../src/db/first-admin.js";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { applyLocalSchema } from "../src/db/local-schema.js";
import { createDatabase } from "../src/db/prisma.js";
import { createIdentity } from "../src/auth/better-auth.js";
import { createApp } from "../src/app.js";

async function setupIdentity(t: TestContext) {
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
    method = body ? "POST" : "GET",
  ) =>
    fetch(base + "/api" + path, {
      method,
      headers: {
        origin,
        ...headers,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
  return { db, request, base, origin, verificationLink: () => link };
}
test("Better Auth sessions and JWTs expire and are revoked together", async (t) => {
  const { db, request, base, origin, verificationLink } =
    await setupIdentity(t);
  const login = { email: "step4@example.org", password: "Test-login-123" };
  const signup = await request(
    "/auth/sign-up/email",
    {},
    { ...login, name: "Test Buyer" },
  );
  assert.equal(signup.status, 200);
  assert.equal((await request("/auth/sign-in/email", {}, login)).status, 403);
  const url = new URL(verificationLink());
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

test("only a verified first admin can bootstrap and role changes apply immediately", async (t) => {
  const { db, request, base, verificationLink } = await setupIdentity(t);
  const credentials = { name: "ArtHub Test", password: "Test-login-123" };
  const signup = (email: string, role?: string) =>
    request("/auth/sign-up/email", {}, { ...credentials, email, role });
  assert.equal((await signup("blocked@example.org", "admin")).status, 400);
  assert.equal(await db.prisma.user.count(), 0);
  assert.equal(verificationLink(), "");
  async function account(email: string, role?: string) {
    assert.equal((await signup(email, role)).status, 200);
    const user = await db.prisma.user.findUniqueOrThrow({ where: { email } });
    assert.equal(user.role, role ?? "buyer");
    if (!role)
      await assert.rejects(
        provisionFirstAdmin(db.prisma, email),
        /verified account/,
      );
    const url = new URL(verificationLink());
    await fetch(base + url.pathname + url.search, { redirect: "manual" });
    const signed = await request(
      "/auth/sign-in/email",
      {},
      { email, password: credentials.password },
    );
    assert.equal(signed.status, 200);
    const cookie = signed.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const { token } = (await (
      await request("/auth/token", { cookie })
    ).json()) as { token: string };
    return {
      email,
      id: user.id,
      cookie: { cookie },
      bearer: { authorization: "Bearer " + token },
    };
  }
  const owner = await account("owner@example.org");
  const artist = await account("artist@example.org", "artist");
  const path = "/users/" + artist.id + "/role";
  const change = (role: string) =>
    request(path, owner.bearer, { role }, "PATCH");
  assert.equal((await change("buyer")).status, 403);
  assert.equal((await request("/favorites", artist.cookie)).status, 403);
  assert.equal(
    (await provisionFirstAdmin(db.prisma, owner.email)).id,
    owner.id,
  );
  await assert.rejects(
    provisionFirstAdmin(db.prisma, artist.email),
    /already exists/,
  );
  assert.equal((await change("buyer")).status, 200);
  assert.equal((await request("/favorites", artist.cookie)).status, 200);
  assert.equal((await request("/favorites", artist.bearer)).status, 200);
  assert.equal((await change("artist")).status, 200);
  assert.equal((await request("/favorites", artist.bearer)).status, 403);
  assert.equal((await request("/favorites", artist.cookie)).status, 403);
  assert.equal(
    (
      await request(
        "/users/" + owner.id + "/role",
        owner.bearer,
        { role: "buyer" },
        "PATCH",
      )
    ).status,
    404,
  );
});
