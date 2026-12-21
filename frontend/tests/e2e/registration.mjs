import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
test("buyer and artist signup, verification, reload and expired link recovery", async (t) => {
  const { browser, origin, db, inbox, verificationCodes, api } =
    await authPreview(t);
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
      url: api + "/api/auth/sign-up/email",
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
    assert.equal(page.url(), origin + "/verify-email");
    const countdown = page.getByRole("button", { name: /Resend in/ });
    assert.ok(await countdown.isDisabled());
    await page.reload();
    await countdown.waitFor();
    assert.ok(await countdown.isDisabled());
    const link = inbox.get(email);
    if (role === "buyer") {
      const code = verificationCodes.get(email);
      const input = page.getByLabel("Verification code");
      const verify = page.getByRole("button", {
        name: "Verify email",
        exact: true,
      });
      await input.fill(code === "123456" ? "654321" : "123456");
      await verify.click();
      await page.getByText(/Invalid or expired code/).waitFor();
        await page.getByRole("button", { name: "Use another email" }).click();
        await page.getByLabel("Registered email address").fill(email);
      await input.fill(code);
      await verify.click();
      await page.getByRole("heading", { name: "Email verified" }).waitFor();
      assert.equal(
        (await db.prisma.user.findUniqueOrThrow({ where: { email } }))
          .emailVerified,
        true,
      );
      await page.goto(link);
      await page.getByRole("heading", { name: /Link expired/ }).waitFor();
      continue;
    }
    if (role === "artist") {
      await db.prisma.user.update({
        where: { email },
        data: { verificationExpiresAt: new Date(0) },
      });
      // The disposable API issues tokens at second precision. The browser clock only controls the UI.
      await delay(1000);
      await page.clock.install();
      await page.clock.fastForward(61000);
      await page.goto(link);
      await page.getByRole("heading", { name: /Link expired/ }).waitFor();
      await page
        .getByRole("button", { name: "Resend verification email" })
        .click();
      await countdown.waitFor();
      assert.ok(
        inbox.get(email) !== link,
        "Expected a fresh verification link",
      );
    }
    await page.goto(inbox.get(email));
    const verified = page.getByRole("heading", { name: "Email verified" });
    await verified.waitFor();
    assert.ok(!page.url().includes("token"));
    assert.equal(
      (await db.prisma.user.findUniqueOrThrow({ where: { email } }))
        .emailVerified,
      true,
    );
    await page.reload();
    await verified.waitFor();
    await page.goto(inbox.get(email));
    await page.getByRole("heading", { name: /Link expired/ }).waitFor();
  }
  assert.equal(requests, 3);
});
