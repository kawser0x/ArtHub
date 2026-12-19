import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
test("role dashboards, admin recovery and keyboard navigation at 200% zoom", async (t) => {
  const { browser, origin, inbox, db } = await authPreview(t);
  const context = await browser.newContext({
    baseURL: origin,
    reducedMotion: "reduce",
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
  const sql = (statement, args) => db.pool.query(statement, args);
  const {
    rows: [artist],
  } = await sql(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('Painter','painter@example.org','artist',true),('Reader','reader@example.org','buyer',true) RETURNING id",
  );
  const {
    rows: [art],
  } = await sql(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock) VALUES ($1,'Ocean','','Ink','/art/coast.svg',2901,1) RETURNING id",
    [artist.id],
  );
  const go = async (path) => {
    await page.goto(path, { waitUntil: "networkidle" });
  };
  const key = (k) => page.keyboard.press(k);
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function reach(loc) {
    await loc.waitFor();
    for (let i = 0; i < 60; i++) {
      if (await loc.evaluate((el) => document.activeElement === el)) return;
      await key("Tab");
    }
    assert.fail("unreachable: " + loc);
  }
  async function activate(name) {
    await reach(button(name));
    await key("Enter");
  }
  async function layouts() {
    await page.evaluate(() => (document.documentElement.style.zoom = "100%"));
    const low = await page.evaluate(() => {
      function lum(color) {
        const rgb = color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((v) => v / 255)
          .map((c) =>
            c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
          );
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      }
      const failures = [];
      for (const el of document.querySelectorAll(
        "a,button,small,p,h1,h2,h3,label,td,th,summary",
      )) {
        if (!el.getClientRects().length || el.matches(":disabled")) continue;
        let parent = el;
        while (
          parent &&
          getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)"
        )
          parent = parent.parentElement;
        if (!parent) continue;
        const fg = lum(getComputedStyle(el).color),
          bg = lum(getComputedStyle(parent).backgroundColor);
        if ((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) < 4.5)
          failures.push(el.textContent.slice(0, 35));
      }
      return failures;
    });
    assert.deepEqual(low, [], page.url() + " contrast");
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        page.url() + " at " + width,
      );
    }
    await page.evaluate(() => (document.documentElement.style.zoom = "200%"));
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.getBoundingClientRect().width <=
          innerWidth + 1,
      ),
    );
  }
  await go("/dashboard/user");
  await layouts();
  await reach(page.getByRole("link", { name: "Plans & billing" }));
  await key("Enter");
  await page.waitForURL("**/dashboard/subscription");
  await go("/artworks/" + art.id);
  await layouts();
  await activate("Buy Now");
  await page.getByText("Order summary").waitFor();
  await activate("Back");
  await sql("UPDATE users SET role='artist' WHERE email=$1", [account.email]);
  await go("/dashboard/artist");
  await layouts();
  await reach(page.getByLabel("Title", { exact: true }));
  await page.keyboard.type("Study");
  await key("Tab");
  assert.equal(await page.locator("input[name=category]:focus").count(), 1);
  await reach(page.getByRole("link", { name: "Profile settings" }));
  await key("Enter");
  await page.waitForURL("**/dashboard/profile");
  await sql("UPDATE users SET role='admin' WHERE email=$1", [account.email]);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/admin/analytics*",
    async (r) => {
      await gate;
      await r.fulfill({ status: 503, json: {} });
    },
    { times: 1 },
  );
  await page.goto("/dashboard/admin");
  await page.locator(".skeleton i").first().waitFor();
  assert.equal(
    await page
      .locator(".skeleton i")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  release();
  await page.getByText("Couldn’t load records.", { exact: false }).waitFor();
  await activate("Retry");
  await page.getByText("Revenue after refunds").waitFor();
  await layouts();
  await activate("Users");
  const select = page.getByLabel("Role for reader@example.org");
  await select.waitFor();
  await layouts();
  await reach(select);
  await key("ArrowDown");
  await key("Enter");
  await activate("Review change");
  await page.locator("dialog[open]").waitFor();
  assert.equal(await page.locator("dialog button:focus").innerText(), "Cancel");
  await key("Escape");
  assert.ok(
    await button("Review change").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await key("Enter");
  await key("Tab");
  await key("Enter");
  await page.getByText("Role updated.", { exact: false }).waitFor();
  assert.equal(
    (await sql("SELECT role FROM users WHERE email='reader@example.org'"))
      .rows[0].role,
    "artist",
  );
  await activate("Listings");
  await activate("Remove");
  await key("Tab");
  await key("Enter");
  await page.getByText("Listing removed.", { exact: false }).waitFor();
  await activate("Transactions");
  await page.getByText("No matching records.", { exact: false }).waitFor();
  await layouts();
  await activate("Audit log");
  await page.getByText("Archived", { exact: false }).waitFor();
  await layouts();
  await go("/browse");
  await layouts();
  await go("/missing-page");
  await page.getByText("Page not found").waitFor();
  await go("/artworks/" + art.id);
  await page.getByText("Page not found").waitFor();
  await go("/");
  await layouts();
});
