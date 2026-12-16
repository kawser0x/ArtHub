import assert from "node:assert/strict";
import test from "node:test";
import { signIn, googleError } from "../src/lib/auth/client";

test("password sign-in uses a fixed dashboard destination regardless of response role", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      user: { id: "1", role: "admin" },
      url: "https://outside.invalid",
    }),
  );
  assert.deepEqual(
    await signIn({ email: "buyer@example.org", password: "example" }),
    { destination: "/dashboard" },
  );
});
test("Google sign-in accepts only Google's HTTPS origin", async (t) => {
  let url = "https://accounts.google.com.invalid/oauth";
  t.mock.method(globalThis, "fetch", async () => Response.json({ url }));
  assert.ok("error" in (await signIn()));
  url = "https://accounts.google.com/o/oauth2/v2/auth?state=example";
  assert.deepEqual(await signIn(), { destination: url });
  assert.match(googleError("account_not_linked"), /original/);
  assert.doesNotMatch(googleError("raw_provider_error"), /raw_provider_error/);
});
test("unverified accounts are offered verification", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: "EMAIL_NOT_VERIFIED" }, { status: 403 }),
  );
  const result = await signIn({
    email: "buyer@example.org",
    password: "example",
  });
  assert.ok("error" in result && result.unverified);
});
