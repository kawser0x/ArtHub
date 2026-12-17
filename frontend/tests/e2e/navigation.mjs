// Run npm run test:nav against a running production preview with Chrome installed.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    baseURL: process.env.WEB_ORIGIN || "http://127.0.0.1:3000",
  });
  page.setDefaultTimeout(10000);
  const press = (key) => page.keyboard.press(key);
  const focused = async (selector) =>
    assert.equal(await page.locator(selector + ":focus").count(), 1, selector);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.getByRole("article").first().waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert.equal(await page.locator('header a[href^="/dashboard"]').count(), 0);
    await press("Tab");
    await focused(".skip");
    await press("Tab");
    await focused("header .brand");
    await press("Tab");
    if (width === 390) {
      await focused(".mobile-nav button");
      await press("Enter");
      await page.locator("dialog[open]").waitFor();
      await focused("dialog button");
      await press("Escape");
      await page.locator("dialog").waitFor({ state: "hidden" });
      await focused(".mobile-nav button");
      await press("Enter");
      await page.locator("dialog[open]").waitFor();
      await press("Tab");
    }
    await focused('nav a[aria-current="page"]');
    await press("Tab");
    await focused('nav a[href="/browse"]');
    await press("Enter");
    await page.waitForURL("**/browse");
    await page
      .locator('header nav a[aria-current="page"][href="/browse"]:visible')
      .waitFor({ state: width === 390 ? "hidden" : "visible" });
    assert.equal(await page.locator("dialog[open]").count(), 0);
    await page.getByRole("searchbox").focus();
    await press("Tab");
    await focused('input[name="category"]');
    console.log(width, "keyboard navigation passed");
  }
  const hrefs = await page
    .locator("header a, footer a")
    .evaluateAll((nodes) => nodes.map((a) => a.getAttribute("href")));
  for (const href of new Set(hrefs)) {
    if (href.startsWith("#")) assert.equal(await page.locator(href).count(), 1);
    else if (href.startsWith("/"))
      assert.equal((await page.request.get(href)).status(), 200, href);
    else assert.equal(href, "https://github.com/kawser0x/ArtHub");
  }
  await page.setViewportSize({ width: 1200, height: 800 });
  for (const [role, slug] of [
    ["buyer", "user"],
    ["artist", "artist"],
    ["admin", "admin"],
  ]) {
    await page.route("**/api/me", (route) => route.fulfill({ json: { role } }));
    await page.goto("/");
    await page
      .locator('header a[href="/dashboard/' + slug + '"]:visible')
      .click();
    await page.getByRole("heading", { name: "Sign in to ArtHub" }).waitFor();
    await page.unroute("**/api/me");
  }
  console.log(
    "Public links and server rejection of simulated browser roles passed",
  );
} finally {
  await browser.close();
}
