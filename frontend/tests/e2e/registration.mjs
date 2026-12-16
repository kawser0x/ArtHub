// Requires a built backend, a running Next.js preview and Chrome.
// Signup requests go only to the disposable test API. No SMTP or persistent data.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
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
const origin = process.env.WEB_ORIGIN || "http://127.0.0.1:3000";

test("registration validates locally and reaches Better Auth with both roles", async (t) => {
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
  const identity = createIdentity(db.prisma, {
    baseURL: origin,
    secret: randomBytes(32).toString("hex"),
    sendLink: async (email, url) => {
      inbox.set(email, url);
    },
    sendReset: async () => assert.fail("Unexpected password reset"),
  });
  const server = createApp(
    (sql, args) => db.pool.query(sql, args),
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
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(7000);
  let requests = 0;
  await page.route("**/api/auth/sign-up/email", async (route) => {
    requests++;
    const payload = route.request().postDataJSON();
    assert.deepEqual(Object.keys(payload).sort(), [
      "email",
      "name",
      "password",
      "role",
    ]);
    if (requests === 1) return route.fulfill({ status: 429, json: {} });
    const response = await route.fetch({
      url:
        "http://127.0.0.1:" + server.address().port + "/api/auth/sign-up/email",
    });
    assert.equal(response.status(), 200);
    await route.fulfill({ response });
  });
  for (const [role, width] of [
    ["buyer", 1280],
    ["artist", 375],
  ]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/register", { waitUntil: "networkidle" });
    const submit = page.getByRole("button", { name: "Create account" });
    const field = (name) => page.locator('input[name="' + name + '"]');
    const email = role + "@example.org";
    await submit.click();
    assert.equal(await page.locator(".ah-field").getByRole("alert").count(), 4);
    assert.equal(
      await page.locator("input:focus").getAttribute("name"),
      "name",
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.getByRole("radio", { name: new RegExp(role, "i") }).check();
    await field("name").fill("Test Artist");
    await field("email").fill(email);
    await field("password").fill("Example-123");
    await field("confirmation").fill("mismatch");
    await submit.click();
    await page.getByText("The passwords don’t match.").waitFor();
    await page.getByLabel("Show passwords").check();
    assert.equal(await field("confirmation").getAttribute("type"), "text");
    await field("confirmation").fill("Example-123");
    if (role === "buyer") {
      assert.equal(requests, 0);
      await submit.click();
      await page.getByText(/Too many attempts/).waitFor();
      assert.equal(await field("email").inputValue(), email);
    }
    await submit.click();
    await page.getByRole("heading", { name: "Check your email" }).waitFor();
    assert.equal(await page.getByText(email).count(), 0);
    await page.getByText(role[0] + "•••@example.org").waitFor();
    assert.equal(new URL(inbox.get(email)).pathname, "/api/auth/verify-email");
    const user = await db.prisma.user.findUniqueOrThrow({ where: { email } });
    assert.equal(user.role, role);
    assert.equal(user.emailVerified, false);
  }
  assert.equal(requests, 3);
});
