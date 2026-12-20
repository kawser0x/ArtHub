import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("login, role boundaries, session refresh, logout and Google cancellation", async (t) => {
  const { browser, origin, db, inbox } = await authPreview(t, {
    clientId: "local-client",
    clientSecret: "test-only",
  });
  const context = await browser.newContext({ baseURL: origin });
  context.setDefaultTimeout(9000);
  const page = await context.newPage();
  const password = "Example-123";
  async function login(email) {
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  }
  for (const [role, slug] of [
    ["buyer", "user"],
    ["artist", "artist"],
    ["admin", "admin"],
  ]) {
    const path = "/dashboard/" + slug;
    const email = role + "@example.org";
    const signup = await context.request.post("/api/auth/sign-up/email", {
      headers: { origin },
      data: {
        name: "Test " + role,
        email,
        password,
        role: role === "admin" ? "buyer" : role,
      },
    });
    assert.equal(signup.status(), 200);
    if (role === "buyer") {
      await login(email);
      await page.getByText("Check verification options").click();
      await page.getByText("b•••@example.org").waitFor();
    }
    await page.goto(inbox.get(email));
    await page.getByRole("heading", { name: "Email verified" }).waitFor();
    if (role === "admin")
      await db.prisma.user.update({ where: { email }, data: { role } });
    await page.setViewportSize({
      width: role === "artist" ? 375 : 1280,
      height: 820,
    });
    await login(email);
    await page.waitForURL(origin + path);
    const heading = page.getByRole("heading", {
      name: new RegExp(role + " dashboard", "i"),
    });
    await heading.waitFor();
    await page.reload();
    await heading.waitFor();
    for (const other of [
      "/dashboard",
      "/register",
      "/login",
      "/dashboard/admin",
      "/dashboard/artist",
      "/dashboard/user",
    ]) {
      await page.goto(other);
      await page.waitForURL(origin + path);
      await heading.waitFor();
    }
    const second = await context.newPage();
    await second.goto(path, { waitUntil: "networkidle" });
    async function openNavigation() {
      await page.goto("/", { waitUntil: "networkidle" });
      if (role === "artist")
        await page.getByRole("button", { name: "Menu" }).click();
      const link = page.locator('header a[href="' + path + '"]:visible');
      await link.waitFor();
      assert.equal(await page.locator('header a[href="/login"]').count(), 0);
      return link;
    }
    await (await openNavigation()).click();
    await page.waitForURL(origin + path);
    await heading.waitFor();
    await openNavigation();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(origin + "/login");
    await second.waitForURL(origin + "/login");
    await second.close();
    assert.equal((await context.request.get("/api/me")).status(), 401);
    await page.goto(path);
    await page.waitForURL(origin + "/login");
    assert.equal(await heading.count(), 0);
  }
  await page.route("https://accounts.google.com/**", async (route) => {
    const url = new URL(route.request().url());
    assert.equal(
      url.searchParams.get("redirect_uri"),
      origin + "/api/auth/callback/google",
    );
    assert.ok(url.searchParams.get("code_challenge"));
    const params = new URLSearchParams({
      state: url.searchParams.get("state"),
      error: "access_denied",
    });
    await route.fulfill({
      status: 302,
      headers: { location: origin + "/api/auth/callback/google?" + params },
    });
  });
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByText("Google sign-in was canceled.").waitFor();
  assert.equal((await context.request.get("/api/me")).status(), 401);
});
