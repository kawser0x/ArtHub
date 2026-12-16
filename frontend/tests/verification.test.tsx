import assert from "node:assert/strict";
import test from "node:test";
import { secondsLeft } from "../src/features/auth/verification";
import { resendVerification } from "../src/lib/auth/client";

test("resend waits for a full minute and catches up after a suspended tab", () => {
  assert.equal(secondsLeft(61000, 1000), 60);
  assert.equal(secondsLeft(61000, 60999), 1);
  assert.equal(secondsLeft(61000, 61000), 0);
  assert.equal(secondsLeft(61000, 140000), 0);
});
test("resend honors the server's retry delay", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "480" } }),
  );
  const result = await resendVerification("user@example.org");
  assert.equal(result.retryAfter, 480);
  assert.ok(result.error);
});
test("mail failures return a retryable message without server details", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("SMTP details", { status: 503 }),
  );
  const result = await resendVerification("user@example.org");
  assert.ok(result.error);
  assert.doesNotMatch(result.error, /SMTP/);
  assert.equal(result.retryAfter, undefined);
});
