import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("profile changes survive refresh and password rotation preserves this browser", async (t) => {
  let uploads = 0;
  const photo = "https://i.ibb.co/test/avatar.png";
  const { browser, origin, inbox } = await authPreview(
    t,
    undefined,
    async () => {
      uploads++;
      return photo;
    },
  );
  const context = await browser.newContext({ baseURL: origin });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const account = {
    name: "Original",
    role: "buyer",
    email: "profile@example.org",
    password: "Original-123",
  };
  const post = (path, data) =>
    context.request.post("/api/auth/" + path, { headers: { origin }, data });
  await page.goto("/dashboard/profile");
  await page.waitForURL(origin + "/login");
  assert.equal((await post("sign-up/email", account)).status(), 200);
  await page.goto(inbox.get(account.email));
  await page.getByText("Email verified").waitFor();
  assert.equal(
    (
      await post("sign-in/email", {
        email: account.email,
        password: account.password,
      })
    ).status(),
    200,
  );
  await page.goto("/dashboard/user", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Profile settings" }).click();
  await page.waitForURL(origin + "/dashboard/profile");
  const name = page.getByLabel("Full name");
  const save = page.getByRole("button", { name: "Save profile" });
  assert.equal(await name.inputValue(), account.name);
  await name.fill("   ");
  assert.ok(await save.isDisabled());
  await name.fill("New Name");
  const bytes = Buffer.from(
    await page.evaluate(
      () => document.createElement("canvas").toDataURL().split(",")[1],
    ),
    "base64",
  );
  await page.route(photo, (route) =>
    route.fulfill({ body: bytes, contentType: "image/png" }),
  );
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: bytes });
  assert.ok(await save.isDisabled());
  await page.getByRole("button", { name: "Upload image" }).click();
  await page.getByText("Uploaded").waitFor();
  await page.route("**/api/me", async (route) => {
    if (route.request().method() === "PATCH")
      return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  await save.click();
  await page.getByText(/Couldn’t save/).waitFor();
  await page.unroute("**/api/me");
  await save.click();
  await page.getByText("Profile saved.").waitFor();
  assert.equal(uploads, 1);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await name.inputValue(), "New Name");
  assert.equal(
    await page.getByAltText("Current avatar").getAttribute("src"),
    photo,
  );
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await page.getByLabel("Remove current avatar").check();
  await save.click();
  await page.getByText("Profile saved.").waitFor();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.getByAltText("Current avatar").count(), 0);

  const next = "New-password-456";
  const current = page.getByLabel("Current password", { exact: true });
  const confirm = page.getByLabel("Confirm new password", { exact: true });
  const update = page.getByRole("button", { name: "Update password" });
  await current.fill("Wrong-password");
  await page.getByLabel("New password", { exact: true }).fill(next);
  await confirm.fill("mismatch");
  await update.click();
  await page.getByText(/don’t match/).waitFor();
  await confirm.fill(next);
  await update.click();
  await page.getByText(/current password is incorrect/).waitFor();
  await current.fill(account.password);
  await update.click();
  await page.getByText(/Password updated/).waitFor();
  assert.equal(await current.inputValue(), "");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await name.inputValue(), "New Name");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(origin + "/login");
  assert.equal(
    (
      await post("sign-in/email", { email: account.email, password: next })
    ).status(),
    200,
  );
});
