import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
test("buyer selects a plan and retries with the same key", async (t) => {
  const { browser, origin, inbox } = await authPreview(t);
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 390, height: 850 },
  });
  context.setDefaultTimeout(10000);
  const account = {
    name: "Collector",
    email: "billing@example.org",
    password: "Example-123",
    role: "buyer",
  };
  const auth = (path, data) =>
    context.request.post("/api/auth/" + path, { headers: { origin }, data });
  assert.equal((await auth("sign-up/email", account)).status(), 200);
  const page = await context.newPage();
  await page.goto(inbox.get(account.email));
  await page.getByText("Email verified").waitFor();
  assert.equal(
    (
      await auth("sign-in/email", {
        email: account.email,
        password: account.password,
      })
    ).status(),
    200,
  );
  await page.route("**/api/me/subscription", (route) =>
    route.fulfill({
      json: {
        plan: "free",
        billingStatus: "none",
        remaining: 2,
        held: 0,
        used: 1,
        end: "2027-01-02T00:00:00Z",
      },
    }),
  );
  const keys = [];
  await page.route("**/api/subscriptions/checkout", (route) => {
    const req = route.request();
    assert.deepEqual(req.postDataJSON(), { plan: "pro" });
    keys.push(req.headers()["idempotency-key"]);
    return keys.length === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({
          json: { url: origin + "/dashboard/subscription?checkout=test" },
        });
  });
  await page.goto("/dashboard/user");
  await page.getByRole("link", { name: "Plans & billing" }).click();
  await page.getByText("2 purchases remaining").waitFor();
  const choose = page.getByRole("button", { name: "Choose Pro" });
  await choose.click();
  await page.locator("main").getByRole("alert").waitFor();
  await choose.click();
  await page.waitForURL("**/subscription?checkout=test");
  await page.getByText("2 purchases remaining").waitFor();
  assert.ok(keys[0] && keys[0] === keys[1]);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
});
