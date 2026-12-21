import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("home search, browse filters, paging, artwork preview and guest actions", async (t) => {
  const { browser, origin, db } = await authPreview(t);
  const {
    rows: [artist],
  } = await db.pool.query(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('Test Artist','painter@example.org','artist',true) RETURNING id",
  );
  await db.pool.query(
    "INSERT INTO artworks(artist,title,category,description,image_url,price_cents,stock) SELECT $1,'Bay '||i,'Coast','Seascape','/art/coast.svg',i*100,CASE WHEN i=13 THEN 0 ELSE 1 END FROM generate_series(1,13) i",
    [artist.id],
  );
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 850 },
  });
  page.setDefaultTimeout(12000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
  const apply = async () => button("Apply filters").click();
  await page.goto("/artists/" + artist.id + "?category=Coast&sort=price_asc");
  await see("Page 1 of 2");
  await link("Next").click();
  await see("Page 2 of 2");
  await link("Bay 13").waitFor();
  assert.equal(await page.getByLabel("Category").inputValue(), "Coast");
  assert.equal(await page.getByLabel("Sort by").inputValue(), "price_asc");
  await link("Previous").click();
  await see("Page 1 of 2");
  await page.goto("/");
  const extras = page.locator(".home-extras");
  assert.equal(await extras.locator("section").count(), 5);
  for (const width of [320, 390, 768, 1360]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.setViewportSize({ width: 390, height: 850 });
  await extras.locator("summary").first().click();
  await extras.locator("details[open] p").waitFor();
  await link("Get started as an artist").click();
  await page.waitForURL("**/register?role=artist");
  assert.ok(await page.locator('input[value="artist"]').isChecked());
  assert.equal(await button("Sign up with Google").count(), 0);
  await page.goto("/");
  await link("Up to $50").click();
  await page.waitForURL("**/browse?max=50");
  assert.equal(await page.getByLabel("Maximum USD").inputValue(), "50");
  await page.goto("/");
  await link("View artwork").click();
  await button("Enlarge artwork").waitFor();
  await link("Sign in to buy").waitFor();
  await page.goto("/");
  await page.getByRole("searchbox").fill("Bay");
  await button("Search").click();
  await page
    .locator(".shop-results strong")
    .getByText("13", { exact: true })
    .waitFor();
  await page.getByLabel("Sort by").selectOption("price_asc");
  await apply();
  await link("Next").click();
  await link("Previous").waitFor();
  assert.match(
    await page.getByRole("navigation", { name: "Pages" }).innerText(),
    /Page 2 of 2/,
  );
  assert.equal(await page.locator("article").count(), 1);
  await link("Bay 13").click();
  await see("Sold out");
  assert.equal(await link("Sign in to buy").count(), 0);
  await button("Menu").click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Browse artworks" })
    .click();
  await page.waitForURL(origin + "/browse");
  await page.getByLabel("Minimum USD").fill("7");
  await page.getByLabel("Maximum USD").fill("5");
  await apply();
  await page
    .getByRole("alert")
    .filter({ hasText: "Enter valid prices" })
    .waitFor();
  await page.getByLabel("Minimum USD").fill("3");
  await page.getByLabel("Sort by").selectOption("price_desc");
  await apply();
  await link("Bay 5").waitFor();
  assert.deepEqual(await page.locator("article h3").allTextContents(), [
    "Bay 5",
    "Bay 4",
    "Bay 3",
  ]);
  await link("Remove filter: minimum $3").click();
  await link("Bay 1").waitFor();
  await page.getByRole("searchbox").fill("absent");
  await apply();
  await see("No artworks found.");
  await link("Clear filters").click();
  await link("Bay 8").or(link("Bay 9")).first().waitFor();
  await page.getByRole("searchbox").fill("Bay 7");
  await apply();
  await page.waitForURL((url) => url.searchParams.get("q") === "Bay 7");
  await link("Bay 7").click();
  await button("Enlarge artwork").click();
  await page.getByRole("dialog", { name: "Bay 7" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Enlarge artwork").click();
  await button("Close preview").click();
  await link("Sign in to buy").click();
  await page.waitForURL("**/login");
});
