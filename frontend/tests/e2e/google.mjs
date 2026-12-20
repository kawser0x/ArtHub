import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createRequire } from "node:module";
import { authPreview } from "./auth-preview.mjs";

const jwt = createRequire(
  new URL("../../../backend/package.json", import.meta.url),
)("jsonwebtoken");

test("Google signup and returning login share one verified buyer account", async (t) => {
  const google = {
    clientId: "test-client.apps.googleusercontent.com",
    clientSecret: "test-only",
  };
  const { browser, origin, db } = await authPreview(t, google);
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(15000);
  const email = "google@example.org";
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const kid = "test-key";
  const localFetch = globalThis.fetch;
  // Simulate Google only. The application handles the real callback and cookies.
  t.mock.method(globalThis, "fetch", async (input, init) => {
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
    return Response.json({
      access_token: "test-only",
      token_type: "Bearer",
      expires_in: 300,
      id_token: jwt.sign(
        { email, email_verified: true, sub: "google-test", name: "Test Buyer" },
        privateKey,
        {
          algorithm: "RS256",
          keyid: kid,
          issuer: "https://accounts.google.com",
          audience: google.clientId,
          expiresIn: "5m",
        },
      ),
    });
  });
  await page.route("https://accounts.google.com/**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const callback = new URL(origin + "/api/auth/callback/google");
    assert.equal(params.get("redirect_uri"), callback.href);
    assert.ok(params.get("state"));
    assert.ok(params.get("code_challenge"));
    callback.searchParams.set("state", params.get("state"));
    callback.searchParams.set("code", "test-code");
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/register");
  await page
    .locator(".role-options label")
    .filter({ hasText: "Artist" })
    .click();
  await button("Sign up with Google").waitFor({ state: "hidden" });
  await page
    .locator(".role-options label")
    .filter({ hasText: "Buyer" })
    .click();
  let userId;
  for (const label of ["Sign up with Google", "Continue with Google"]) {
    await button(label).click();
    await page.waitForURL(origin + "/dashboard/user");
    await page.reload();
    const me = await (await page.request.get("/api/me")).json();
    assert.equal(me.email, email);
    assert.equal(me.role, "buyer");
    userId ??= me.id;
    assert.equal(me.id, userId);
    assert.equal(await db.prisma.user.count(), 1);
    assert.equal(
      await db.prisma.account.count({
        where: { providerId: "google", userId },
      }),
      1,
    );
    await button("Sign out").click();
    await page.waitForURL(origin + "/login");
    assert.equal((await page.request.get("/api/me")).status(), 401);
  }
});
