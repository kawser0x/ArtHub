import sharp from "sharp";
import { imgbb, type ImageHost } from "../src/integrations/imgbb.js";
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
import nodemailer from "nodemailer";
import { verificationMessage } from "../src/auth/verification.js";
import { deliverPublicationEmails } from "../src/modules/artworks/email.js";
import { googleCredentials } from "../src/config/env.js";

async function setupIdentity(
  t: TestContext,
  google?: { clientId: string; clientSecret: string },
  restored?: PGlite,
  host?: ImageHost,
) {
  const pg = restored ?? new PGlite();
  if (!restored) await applyLocalSchema(pg);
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
  const mail = nodemailer.createTransport({ jsonTransport: true });
  const inbox: string[] = [];
  const codes: string[] = [];
  const resets = new Map<string, string>();
  let rejectMail = false;
  const identity = createIdentity(db.prisma, {
    baseURL: origin,
    google,
    secret: randomBytes(32).toString("hex"),
    sendReset: async (email, token) => {
      resets.set(email, token);
    },
    sendLink: async (email, url, code) => {
      if (rejectMail) throw new Error("private SMTP failure details");
      const result = await mail.sendMail(
        verificationMessage("no-reply@example.org", email, url, code),
      );
      const message = JSON.parse(result.message.toString());
      assert.equal(message.to[0].address, email);
      assert.match(message.text, /15 minutes/);
      assert.match(code, /^\d{6}$/);
      assert.ok(message.text.includes(code));
      codes.push(code);
      link = message.text.trim().split("\n").at(-1);
      inbox.push(link);
    },
  });
  const server = createApp(
    (sql, args) => db.pool.query(sql, args),
    db.check,
    identity,
    host,
    undefined,
    undefined,
    db.pool,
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
  return {
    db,
    request,
    base,
    origin,
    verificationLink: () => link,
    inbox,
    codes,
    resets,
    rejectMail: (value: boolean) => {
      rejectMail = value;
    },
  };
}
test("reset codes are email-bound, rotate, lock after five misses and work once", async (t) => {
  const { request, resets } = await setupIdentity(t);
  const email = "reset@example.org";
  await request("/auth/sign-up/email", {}, {
    email, name: "Reset Buyer", password: "Original-123",
  });
  const issue = async () => {
    assert.equal((await request("/auth/request-password-reset", {}, { email })).status, 200);
    const code = resets.get(email);
    assert(code);
    return code;
  };
  const submit = (token: string, address = email) =>
    request("/auth/reset-password", {}, {
      email: address, token, newPassword: "Changed-123",
    });
  const first = await issue();
  const second = await issue();
  assert.equal((await submit(second, "other@example.org")).status, 400);
  const wrong = second === "000000" ? "111111" : "000000";
  assert.equal((await submit(first === second ? wrong : first)).status, 400);
  for (let i = 0; i < 4; i++)
    assert.equal((await submit(wrong)).status, 400);
  assert.equal((await submit(second)).status, 400);
  const latest = await issue();
  const results = await Promise.all([submit(latest), submit(latest)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});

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
 const audit=await (await request("/admin/audit",owner.bearer)).json();
 assert.equal(audit.items.length,2);
 assert.equal(audit.items[0].target,artist.id);
 assert.equal((await request("/admin/users",artist.cookie)).status,403);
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

test("verification links expire, rotate and admit one concurrent click", async (t) => {
  const { db, request, base, inbox } = await setupIdentity(t);
  const email = "links@example.org";
  const login = { email, password: "Example#1234" };
  const send = () => request("/auth/send-verification-email", {}, { email });
  const click = (link: string) => {
    const { pathname, search } = new URL(link);
    return fetch(base + pathname + search, { redirect: "manual" });
  };
  const signup = await request(
    "/auth/sign-up/email",
    {},
    { ...login, name: "Link Test" },
  );
  assert.equal(signup.status, 200);
  assert.equal(inbox.length, 1);
  const account = await db.prisma.user.findUniqueOrThrow({ where: { email } });
  assert.match(account.verificationDigest!, /^[a-f0-9]{64}$/);
  assert(
    Math.abs(account.verificationExpiresAt!.getTime() - Date.now() - 900000) <
      10000,
  );
  assert.equal((await send()).status, 200);
  assert.equal(inbox.length, 1);
  // Advance application time without sleeping through the delivery cooldown.
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61000 });
  try {
    assert.equal((await send()).status, 200);
    assert.equal(inbox.length, 2);
    assert.equal((await click(inbox[0])).status, 400);
    t.mock.timers.tick(901000);
    assert.equal((await click(inbox[1])).status, 400);
    assert.equal((await request("/auth/sign-in/email", {}, login)).status, 403);
    assert.equal((await send()).status, 200);
    assert.equal(inbox.length, 3);
    const clicks = await Promise.all([click(inbox[2]), click(inbox[2])]);
    assert.equal(clicks.filter((r) => r.status === 400).length, 1);
    assert.equal(
      clicks.filter((r) => r.status === 200 || r.status === 302).length,
      1,
    );
    assert.equal((await click(inbox[2])).status, 400);
    assert.equal((await request("/auth/sign-in/email", {}, login)).status, 200);
    const verified = await db.prisma.user.findUniqueOrThrow({
      where: { email },
    });
    assert.equal(verified.emailVerified, true);
    assert.equal(verified.verificationDigest, null);
  } finally {
    t.mock.timers.reset();
  }
});

test("registration surfaces mail failure and code verification consumes both methods", async (t) => {
  const {db,request,base,inbox,codes,rejectMail}=await setupIdentity(t);
  const email="otp@example.org";
  const signup=()=>request("/auth/sign-up/email",{},{email,name:"OTP test",password:"Example123!"});
  const verify=(code:string)=>request("/auth/verify-code",{},{email,code});
  rejectMail(true);
  const failed=await signup();
  assert.equal(failed.status,503);
  assert.equal((await failed.json()).code,"MAIL_UNAVAILABLE");
  rejectMail(false);
  assert.equal((await signup()).status,200);
  assert.equal(inbox.length,1);
  const wrong=codes[0]==="000000"?"111111":"000000";
  for(let i=0;i<5;i++) assert.equal((await verify(wrong)).status,400);
  assert.equal((await verify(codes[0])).status,400);
  await db.prisma.user.update({where:{email},data:{verificationExpiresAt:new Date(0)}});
  assert.equal((await request("/auth/send-verification-email",{},{email})).status,200);
  const results=await Promise.all([verify(codes[1]),verify(codes[1])]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
  assert.equal((await fetch(base+"/api/auth/verify-email"+new URL(inbox[1]).search)).status,400);
  assert.equal((await db.prisma.user.findUniqueOrThrow({where:{email}})).emailVerified,true);
});

test("failed mail is retryable and resend requests are bounded", async (t) => {
  const { db, request, inbox, rejectMail } = await setupIdentity(t);
  const email = "delivery@example.org";
  const send = () => request("/auth/send-verification-email", {}, { email });
  await request(
    "/auth/sign-up/email",
    {},
    { email, name: "Test", password: "Test#12345" },
  );
  assert.equal(inbox.length, 1);
  await db.prisma.user.update({
    where: { email },
    data: { verificationExpiresAt: new Date(0) },
  });
  rejectMail(true);
  const failure = await send();
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /private SMTP/);
  const pending = await db.prisma.user.findUniqueOrThrow({ where: { email } });
  assert.equal(pending.emailVerified, false);
  assert.equal(pending.verificationDigest, null);
  rejectMail(false);
  assert.equal((await send()).status, 200);
  assert.equal(inbox.length, 2);
  for (let i = 0; i < 3; i++) assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 429);
  assert.equal(inbox.length, 2);
});

test("Google OAuth validates callbacks and keeps existing identities separate", async (t) => {
  const google = {
    clientId: "test-client.apps.googleusercontent.com",
    clientSecret: "test-only",
  };
  const { db, request, origin } = await setupIdentity(t, google);
  const { generateKeyPairSync } = await import("node:crypto");
  const { default: jwt } = await import("jsonwebtoken");
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const kid = "test-key";
  const email = "google@example.org";
  let profile = { email, sub: "google-123", email_verified: true };
  let exchanges = 0;
  const localFetch = globalThis.fetch;
  // Keep the real Better Auth provider, state checks, PKCE and signature verification.
  // Only the provider's HTTPS responses are simulated.
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "127.0.0.1") return localFetch(input, init);
      if (url.href === "https://www.googleapis.com/oauth2/v3/certs")
        return Response.json({
          keys: [
            {
              ...publicKey.export({ format: "jwk" }),
              kid,
              alg: "RS256",
              use: "sig",
            },
          ],
        });
      assert.equal(url.href, "https://oauth2.googleapis.com/token");
      exchanges++;
      const token = jwt.sign(
        { ...profile, name: "Example Artist", role: "admin" },
        privateKey,
        {
          algorithm: "RS256",
          keyid: kid,
          issuer: "https://accounts.google.com",
          audience: google.clientId,
          expiresIn: "5m",
        },
      );
      return Response.json({
        access_token: "local-token",
        token_type: "Bearer",
        expires_in: 300,
        id_token: token,
      });
    },
  );
  const cookies = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  const start = (callbackURL = origin + "/") =>
    request(
      "/auth/sign-in/social",
      {},
      {
        provider: "google",
        callbackURL,
        errorCallbackURL: origin + "/",
        disableRedirect: true,
      },
    );
  assert.equal((await start("https://outside.invalid/")).status, 403);
  async function callback(cancel = false) {
    const response = await start();
    assert.equal(response.status, 200);
    const url = new URL(((await response.json()) as { url: string }).url);
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(
      url.searchParams.get("redirect_uri"),
      origin + "/api/auth/callback/google",
    );
    assert(url.searchParams.get("code_challenge"));
    const state = url.searchParams.get("state");
    assert(state);
    const params = new URLSearchParams({ state });
    params.set(
      cancel ? "error" : "code",
      cancel ? "access_denied" : "test-code",
    );
    const result = await request("/auth/callback/google?" + params, {
      cookie: cookies(response),
    });
    assert.equal(result.status, 302);
    const redirect = new URL(result.headers.get("location")!, origin);
    assert.equal(redirect.origin, origin);
    return {
      cookie: cookies(result),
      error: redirect.searchParams.get("error"),
    };
  }
  assert.equal((await callback(true)).error, "access_denied");
  assert.equal(exchanges, 0);
  assert.equal(await db.prisma.session.count(), 0);
  profile.email_verified = false;
  assert((await callback()).error);
  assert.equal(await db.prisma.user.count(), 0);
  assert.equal(await db.prisma.session.count(), 0);
  profile.email_verified = true;
  const signed = await callback();
  assert.equal(signed.error, null);
  const me = await request("/me", { cookie: signed.cookie });
  assert.equal(me.status, 200);
  const user = (await me.json()) as { role: string; email: string; id: string };
  assert.equal(user.role, "buyer");
  assert.equal(user.email, email);
  assert.equal((await callback()).error, null);
  assert.equal(await db.prisma.user.count(), 1);
  assert.equal(await db.prisma.account.count(), 1);
  const sessions = await db.prisma.session.count();
  profile = { ...profile, email_verified: false };
  assert((await callback()).error);
  profile = {
    email: "artist@example.org",
    sub: "google-456",
    email_verified: true,
  };
  const existing = await db.prisma.user.create({
    data: {
      email: profile.email,
      name: "Artist",
      role: "artist",
      emailVerified: true,
      accounts: {
        create: {
          providerId: "credential",
          accountId: "local-account",
          password: "test-hash",
        },
      },
    },
  });
  assert.equal((await callback()).error, "account_not_linked");
  assert.equal(
    await db.prisma.account.count({ where: { userId: existing.id } }),
    1,
  );
  assert.equal(await db.prisma.user.count(), 2);
  assert.equal(await db.prisma.session.count(), sessions);
});

test("Google credentials are optional but must be configured together", () => {
  assert.equal(googleCredentials({}), undefined);
  assert.throws(
    () => googleCredentials({ GOOGLE_CLIENT_ID: "test" }),
    /together/,
  );
  assert.throws(
    () => googleCredentials({ GOOGLE_CLIENT_SECRET: "test" }),
    /together/,
  );
});

test("account cutover restores a snapshot and preserves login and marketplace access", async (t) => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { hashPassword } = await import("better-auth/crypto");
  const { default: jwt } = await import("jsonwebtoken");
  const source = new PGlite();
  const migration = (name: string) =>
    readFileSync("prisma/migrations/" + name + "/migration.sql", "utf8");
  for (const dir of readdirSync("prisma/migrations")
    .sort()
    .filter((d) => /^000[1-4]_/.test(d)))
    await source.exec(migration(dir));
  const oldEmail = "legacy@example.org";
  const nativeEmail = "native@example.org";
  const pendingEmail = "pending@example.org";
  const password = "Original-pass1!";
  await source.exec(`
 INSERT INTO users(email,name,role,password_hash,verified_at,email_verified) VALUES
 ('legacy@example.org','Legacy','artist','legacy-scrypt',now(),true),
 ('pending@example.org','Pending','buyer','',null,false),
 ('native@example.org','Native','buyer',null,null,true);
 INSERT INTO artworks(artist,title,category,description,image_url,price_cents,stock)
 SELECT id,'Ocean','Print','','/art/coast.svg',1000,1 FROM users WHERE role='artist';
 INSERT INTO favorites SELECT u.id,a.id FROM users u CROSS JOIN artworks a WHERE u.email='native@example.org';
 `);
  await source.query(
    "INSERT INTO accounts(user_id,account_id,provider_id,password) SELECT id,id::text,'credential',$1 FROM users WHERE email=$2",
    [await hashPassword(password), nativeEmail],
  );
  const snapshot = async (pg: PGlite) =>
    (
      await pg.query<{ id: string; email: string }>(
        "SELECT u.id,u.email,u.name,u.role,u.email_verified,u.verified_at,a.id AS artwork,f.artwork AS favorite FROM users u LEFT JOIN artworks a ON u.id=a.artist LEFT JOIN favorites f ON f.buyer=u.id ORDER BY u.email",
      )
    ).rows;
  const before = await snapshot(source);
  const backup = await source.dumpDataDir();
  await source.close();
  const pg = new PGlite({ loadDataDir: backup });
  assert.deepEqual(await snapshot(pg), before);
  for (const dir of readdirSync("prisma/migrations").sort())
    if (/^\d+_/.test(dir) && dir >= "0005_") await pg.exec(migration(dir));
  assert.deepEqual(await snapshot(pg), before);
  const { db, request, resets, verificationLink, base } = await setupIdentity(
    t,
    undefined,
    pg,
  );
  assert.equal(await db.prisma.account.count(), 3);
  assert.equal(await db.prisma.account.count({ where: { password: null } }), 2);
  const oldId = before.find((u) => u.email === oldEmail)!.id;
  const oldToken = jwt.sign({}, "legacy", { subject: oldId, expiresIn: "1h" });
  for (const path of ["register", "verify", "resend", "login"]) {
    assert.equal((await request("/auth/" + path, {}, {})).status, 404);
  }
  assert.equal(
    (await request("/me", { authorization: "Bearer " + oldToken })).status,
    401,
  );
  const login = (email: string, password: string) =>
    request("/auth/sign-in/email", {}, { email, password });
  const fresh = "Replacement-pass1!";
  async function reset(email: string) {
    assert.equal(
      (await request("/auth/request-password-reset", {}, { email })).status,
      200,
    );
    const token = resets.get(email);
    assert(token);
    assert.match(token, /^\d{6}$/);
    const submit = () =>
      request("/auth/reset-password", {}, { email, token, newPassword: fresh });
    assert.equal((await submit()).status, 200);
    assert.equal((await submit()).status, 400);
  }
  const listing = {
    title: "Sunrise",
    category: "Oil",
    description: "",
    priceCents: 2500,
    stock: 1,
    uploadId: (
      await db.prisma.upload.create({
        data: {
          ownerId: oldId,
          purpose: "artwork",
          url: "https://i.ibb.co/test/art.jpg",
        },
      })
    ).id,
  };
  const cookie = (r: Response) => ({
    cookie: r.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; "),
  });
  const buyer = await login(nativeEmail, password);
  assert.equal(buyer.status, 200);
  assert.equal(
    (await request("/artworks", cookie(buyer), listing)).status,
    403,
  );
  assert.equal((await login(oldEmail, password)).status, 401);
  await reset(oldEmail);
  const artist = await login(oldEmail, fresh);
  assert.equal(artist.status, 200);
  assert.equal(
    (await request("/artworks", cookie(artist), listing)).status,
    201,
  );
  assert.equal(
    (await request("/me", { authorization: "Bearer " + oldToken })).status,
    401,
  );
  await reset(pendingEmail);
  assert.equal((await login(pendingEmail, fresh)).status, 403);
  await request("/auth/send-verification-email", {}, { email: pendingEmail });
  const url = new URL(verificationLink());
  await fetch(base + url.pathname + url.search, { redirect: "manual" });
  assert.equal((await login(pendingEmail, fresh)).status, 200);
});

test("image uploads validate bytes and bind artwork writes to owner and purpose", async (t) => {
  let calls = 0;
  const host = imgbb("private-key", async (endpoint, init) => {
    calls++;
    assert.equal(endpoint, "https://api.imgbb.com/1/upload");
    const data = init?.body;
    assert.ok(data instanceof FormData);
    assert.equal(data.get("key"), "private-key");
    const image = data.get("image");
    assert.ok(image instanceof Blob);
    assert.equal(
      (await sharp(await image.arrayBuffer()).metadata()).exif,
      undefined,
    );
    if (calls === 1) throw new Error("private-key");
    return Response.json({
      success: true,
      data: {
        url: "https://i.ibb.co/art/image.png",
        delete_url: "private-delete",
      },
    });
  });
  const { base, origin, db, request, verificationLink } = await setupIdentity(
    t,
    undefined,
    undefined,
    host,
  );
  async function login(email: string, role: string) {
    const password = "Example-123";
    assert.equal(
      (
        await request(
          "/auth/sign-up/email",
          {},
          { name: "Test", email, role, password },
        )
      ).status,
      200,
    );
    const url = new URL(verificationLink());
    await fetch(base + url.pathname + url.search, { redirect: "manual" });
    const signed = await request(
      "/auth/sign-in/email",
      {},
      { email, password },
    );
    return {
      cookie: signed.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    };
  }
  const artist = await login("owner@example.org", "artist");
  const other = await login("other@example.org", "artist");
  const buyer = await login("collector@example.org", "buyer");
  const png = await sharp({
    create: { width: 3, height: 4, channels: 3, background: "green" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  function upload(
    session: Record<string, string>,
    purpose: string,
    bytes: Uint8Array = png,
    type = "image/png",
  ) {
    const form = new FormData();
    form.set("purpose", purpose);
    form.set("image", new Blob([new Uint8Array(bytes)], { type }), "fake.png");
    return fetch(base + "/api/uploads", {
      method: "POST",
      headers: { ...session, origin },
      body: form,
    });
  }
  assert.equal((await upload({}, "avatar")).status, 401);
  assert.equal((await upload(buyer, "artwork")).status, 403);
  assert.equal((await upload(artist, "unknown")).status, 400);
  assert.equal(
    (await upload(artist, "artwork", Buffer.from("<svg/>"))).status,
    415,
  );
  assert.equal(
    (await upload(artist, "artwork", png, "image/jpeg")).status,
    415,
  );
  assert.equal(
    (await upload(artist, "artwork", png.subarray(0, 32))).status,
    415,
  );
  assert.equal(
    (await upload(artist, "artwork", new Uint8Array(5 * 1024 * 1024 + 1)))
      .status,
    413,
  );
  assert.equal(calls, 0);
  const failed = await upload(artist, "artwork");
  assert.equal(failed.status, 502);
  assert.doesNotMatch(await failed.text(), /private-key/);
  assert.equal(await db.prisma.upload.count(), 0);
  const saved = await upload(artist, "artwork");
  assert.equal(saved.status, 201);
  const { uploadId, url } = await saved.json();
  assert.equal(url, "https://i.ibb.co/art/image.png");
  const avatar = await (await upload(artist, "avatar")).json();
  const body = {
    uploadId,
    title: "Print",
    priceCents: 1000,
    category: "Ink",
    stock: 1,
    description: "",
  };
  assert.equal((await request("/artworks", other, body)).status, 404);
  assert.equal((await request("/artworks", buyer, body)).status, 403);
  assert.equal((await request("/artworks", {}, body)).status, 401);
  for (const invalid of [
    {artistId: "other"}, {imageUrl: url}, {title: "  "}, {category: ""},
    {priceCents: 1.25}, {priceCents: 2147483648}, {description:"a".repeat(5001)},
  ]) {
    assert.equal((await request("/artworks",artist,{...body,...invalid})).status,400);
  }
  assert.equal(
    (await request("/artworks", artist, { ...body, uploadId: avatar.uploadId }))
      .status,
    404,
  );
  assert.equal(
    (await request("/artworks", artist, { ...body, priceCents: -1 })).status,
    400,
  );
  assert.equal(await db.prisma.artwork.count(), 0);
  assert.equal(await db.prisma.publicationEmail.count(), 0);
  const created = await request("/artworks", artist, {
    ...body, stock: undefined, title: "  Print  ", description:"  Block print  ", priceCents: 2901,
  });
  assert.equal(created.status, 201);
  const row = await created.json();
  assert.equal(created.headers.get("location"),"/api/artworks/"+row.id);
  assert.equal(row.price_cents,2901);
  assert.equal(row.currency,"USD");
  assert.equal(row.title,"Print");
  assert.equal(row.description,"Block print");
  assert.equal(row.stock,1);
  assert.equal(row.artist,(await (await request("/me",artist)).json()).id);
  const catalog=await (await request("/artworks")).json();
  assert.equal(catalog[0].id,row.id);
  assert.equal(catalog[0].price_cents,2901);
  assert.equal(row.image_url, url);
  assert.equal(row.upload_id, uploadId);
  const notices: { to: string; subject: string; text: string }[] = [];
  let offline = true;
  const deliver = (admin?: string) =>
    deliverPublicationEmails(db.pool, origin, admin, async (mail) => {
      if (offline && mail.to === "admin@example.org") throw Error("SMTP down");
      notices.push(mail);
    });
  assert.equal(await db.prisma.publicationEmail.count(), 2);
  await deliver();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].to, "owner@example.org");
  assert.match(notices[0].subject, /live/);
  await deliver("admin@example.org");
  assert.equal(notices.length, 1);
  const deferred = await db.pool.query(
    "UPDATE publication_emails SET next_attempt=now() WHERE recipient='admin' AND next_attempt>now() AND sent_at IS NULL",
  );
  assert.equal(deferred.rowCount, 1);
  offline = false;
  await Promise.all([deliver("admin@example.org"), deliver("admin@example.org")]);
  assert.equal(notices.length, 2);
  assert.equal(notices[1].to, "admin@example.org");
  assert.match(notices[1].text, /Test published/);
  for (const mail of notices) {
    assert.ok(mail.text.includes(origin + "/artworks/" + row.id));
    assert.match(mail.text, /Title: Print/);
    assert.match(mail.text, /\$29\.01 USD/);
    assert.doesNotMatch(mail.text, /@example.org/);
  }
  assert.equal(
    (await request("/artworks/" + row.id, artist, body, "PUT")).status,
    200,
  );
  assert.equal(
    (await request("/artworks/" + row.id, other, body, "PUT")).status,
    404,
  );
  const path="/artworks/"+row.id;
  assert.equal((await request(path,other,undefined,"DELETE")).status,404);
  assert.equal((await (await request("/me/artworks",artist)).json())[0].id,row.id);
  assert.equal((await request(path,artist,undefined,"DELETE")).status,204);
  assert.equal((await request(path)).status,404);
  assert.equal((await request(path,artist,body,"PUT")).status,404);
  assert.deepEqual(await (await request("/me/artworks",artist)).json(),[]);
  const quota = async () =>
    (await (await request("/me/artworks?include=allowance", artist)).json()).allowance;
  assert.deepEqual(await quota(), { used: 1, freeLimit: 5, purchased: 0, remaining: 4 });
  for (let i = 0; i < 3; i++)
    assert.equal((await request("/artworks", artist, body)).status, 201);
  const race = await Promise.all([
    request("/artworks", artist, body),
    request("/artworks", artist, body),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  const sixth = await request("/artworks", artist, body);
  assert.equal(sixth.status, 409);
  assert.equal((await sixth.json()).error.code, "PUBLICATION_LIMIT");
  assert.deepEqual(await quota(), { used: 5, freeLimit: 5, purchased: 0, remaining: 0 });
  const fifth = await race.find((r) => r.status === 201)!.json();
  assert.equal((await request("/artworks/" + fifth.id, artist, body, "PUT")).status, 200);
  assert.equal((await request("/artworks", other, body)).status, 404);
  assert.equal(await db.prisma.artwork.count(), 5);
  assert.equal(await db.prisma.publicationEmail.count(), 10);
  assert.equal((await request("/artworks/" + fifth.id, artist, undefined, "DELETE")).status, 204);
  await deliver("admin@example.org");
  assert.equal(notices.length, 8);
  assert.ok(notices.every((mail) => !mail.text.includes(fifth.id)));
  assert.equal(await db.prisma.publicationEmail.count({ where: { nextAttempt: { not: null } } }), 0);
  assert.equal(calls, 3);
  for (const format of ["jpeg", "webp"] as const) {
    const converted = await sharp(png).toFormat(format).toBuffer();
    const result = await upload(buyer, "avatar", converted, "image/" + format);
    assert.equal(result.status, 201);
    assert.equal((await result.json()).purpose, "avatar");
  }
});

test("profile edits are limited to the verified owner and password changes rotate sessions", async (t) => {
  const { db, request, base, verificationLink } = await setupIdentity(t);
  const password = "Current-pass1!";
  async function account(email: string) {
    assert.equal(
      (
        await request(
          "/auth/sign-up/email",
          {},
          { email, password, name: "Original" },
        )
      ).status,
      200,
    );
    const link = new URL(verificationLink());
    await fetch(base + link.pathname + link.search, { redirect: "manual" });
    return db.prisma.user.findUniqueOrThrow({ where: { email } });
  }
  async function login(email: string, secret = password) {
    const result = await request(
      "/auth/sign-in/email",
      {},
      { email, password: secret },
    );
    assert.equal(result.status, 200);
    return {
      cookie: result.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    };
  }
  const user = await account("owner@example.org");
  const stranger = await account("other@example.org");
  const session = await login(user.email);
  const second = await login(user.email);
  const other = await login(stranger.email);
  const avatar = await db.prisma.upload.create({
    data: {
      ownerId: user.id,
      purpose: "avatar",
      url: "https://i.ibb.co/example/face.png",
    },
  });
  const art = await db.prisma.upload.create({
    data: {
      ownerId: user.id,
      purpose: "artwork",
      url: "https://i.ibb.co/example/art.png",
    },
  });
  const edit = (headers: Record<string, string>, body: unknown) =>
    request("/me", headers, body, "PATCH");
  assert.equal((await edit({}, { name: "Anonymous" })).status, 401);
  for (const body of [
    {},
    { name: " " },
    { name: "a".repeat(121) },
    { name: "Changed", id: user.id },
    { role: "admin" },
    { image: avatar.url },
    { email: user.email },
  ]) {
    assert.equal((await edit(other, body)).status, 400);
  }
  assert.equal(
    (await edit(other, { name: "Changed", avatarUploadId: avatar.id })).status,
    404,
  );
  assert.equal((await edit(session, { avatarUploadId: art.id })).status, 404);
  assert.equal(
    (await edit(session, { name: "  New name  ", avatarUploadId: avatar.id }))
      .status,
    200,
  );
  assert.equal((await edit(session, { name: "Updated" })).status, 200);
  const saved = await (await request("/me", session)).json();
  assert.equal(saved.name, "Updated");
  assert.equal(saved.image, avatar.url);
  assert.equal(saved.hasPassword, true);
  assert.equal((await (await request("/me", other)).json()).name, "Original");
  assert.equal((await edit(session, { avatarUploadId: null })).status, 200);
  assert.equal((await (await request("/me", session)).json()).image, null);
  const change = {
    currentPassword: password,
    newPassword: "Replacement-pass1!",
    revokeOtherSessions: true,
  };
  assert.equal(
    (await request("/auth/change-password", {}, change)).status,
    401,
  );
  assert.equal(
    (
      await request("/auth/change-password", session, {
        ...change,
        currentPassword: "wrong",
      })
    ).status,
    400,
  );
  const changed = await request("/auth/change-password", session, change);
  assert.equal(changed.status, 200);
  assert.equal((await request("/me", second)).status, 401);
  assert.equal(
    (await request("/auth/sign-in/email", {}, { email: user.email, password }))
      .status,
    401,
  );
  await login(user.email, change.newPassword);
  await login(stranger.email);
});
