import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("email recovery rejects invalid, expired and reused codes and revokes sessions", async (t) => {
  const { browser, origin, inbox, resetCodes, db } = await authPreview(t);
  // Match the local PostgreSQL timezone that caused freshly issued codes to fail.
  await db.pool.query("SET TIME ZONE 'Asia/Dhaka'");
  assert.equal((await db.pool.query("SHOW TIME ZONE")).rows[0].TimeZone, "Asia/Dhaka");
  const original = await browser.newContext({ baseURL: origin });
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 375, height: 840 },
  });
  page.setDefaultTimeout(20000);
  const email = "recovery@example.org",
    password = "Original-123",
    fresh = "Updated-456!";
  const post = (path, data) =>
    original.request.post("/api/auth/" + path, { headers: { origin }, data });
  assert.equal(
    (
      await post("sign-up/email", {
        email,
        password,
        name: "Test Buyer",
        role: "buyer",
      })
    ).status(),
    200,
  );
  await page.goto(inbox.get(email));
  await page.getByRole("heading", { name: "Email verified" }).waitFor();
  assert.equal(
    (await post("sign-in/email", { email, password })).status(),
    200,
  );
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const link = (name) => page.getByRole("link", { name, exact: true }).click();
  const field = (name) => page.getByLabel(name, { exact: true });
  const request = async (address) => {
    await page.getByRole("heading", { name: "Forgot password?" }).waitFor();
    await field("Email address").fill(address);
    await button("Send reset code");
    await page.waitForURL(origin + "/reset-password");
    await field("Reset code").waitFor();
    await page.waitForFunction(
      (value) => document.querySelector('input[name="email"]')?.value === value,
      address,
    );
  };
  const reset = async (code, confirm = fresh) => {
    await field("Reset code").fill(code);
    await field("New password").fill(fresh);
    await field("Confirm new password").fill(confirm);
    await button("Reset password");
  };
  const rejected = () =>
    page.getByRole("alert").filter({ hasText: "invalid or expired" }).waitFor();
  await page.goto("/login");
  await link("Forgot password?");
  await request("nobody@example.org");
  assert.equal(resetCodes.size, 0);
  await link("Request a new code");
  await request(email);
  const wrong = resetCodes.get(email) === "123456" ? "654321" : "123456";
  await reset(wrong, "mismatch");
  await page.getByText("The passwords don’t match.").waitFor();
  await reset(wrong);
  await rejected();
  await db.prisma.verification.updateMany({ data: { expiresAt: new Date(0) } });
  await reset(resetCodes.get(email));
  await rejected();
  await link("Request a new code");
  await request(email);
  const token = resetCodes.get(email);
  assert(token);
  assert.match(token, /^\d{6}$/);
  await reset(token);
  await page.getByRole("heading", { name: "Password updated" }).waitFor();
  assert.equal((await original.request.get("/api/me")).status(), 401);
  assert.equal(
    (await post("reset-password", { email, token, newPassword: password })).status(),
    400,
  );
  await link("Sign in");
  await field("Email address").fill(email);
  await field("Password").fill(password);
  await button("Sign in");
  await page.getByText(/Check your email and password/).waitFor();
  await field("Password").fill(fresh);
  await button("Sign in");
  await page.waitForURL(origin + "/dashboard/user");
  for (const path of ["/forgot-password", "/reset-password"]) {
    await page.goto(path);
    await page.waitForURL(origin + "/dashboard/user");
  }
});
