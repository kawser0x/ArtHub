import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
import { Payments } from "../../../backend/dist/src/modules/payments/stripe.js";
import { requestRefund } from "../../../backend/dist/src/modules/payments/refunds.js";

test("artist and buyer see the same reservation, sale and refund", async (t) => {
  let payments, session;
  const { browser, origin, db, inbox } = await authPreview(
    t,
    undefined,
    undefined,
    (pool, base) => {
      const provider = {
        checkout: {
          sessions: {
            async create(input) {
              session = {
                ...input,
                id: "cs_member",
                url: input.success_url,
                currency: "usd",
                amount_total: input.line_items[0].price_data.unit_amount,
              };
              return session;
            },
          },
        },
        refunds: {
          async create(input) {
            return {
              ...input,
              id: "re_member",
              currency: "usd",
              status: "succeeded",
            };
          },
        },
      };
      payments = new Payments(pool, provider, base, "test", {});
      return payments;
    },
  );
  const sql = async (q, args) => (await db.pool.query(q, args)).rows[0];
  async function signin(role) {
    const ctx = await browser.newContext({
      baseURL: origin,
      viewport: { width: 390, height: 850 },
    });
    ctx.setDefaultTimeout(15000);
    const page = await ctx.newPage();
    const email = role + "@example.org",
      password = "Sample-Company1!";
    const auth = async (path, data) =>
      assert.equal(
        (
          await ctx.request.post("/api/auth/" + path, {
            headers: { origin },
            data,
          })
        ).status(),
        200,
      );
    await auth("sign-up/email", { name: role, email, password, role });
    await page.goto(inbox.get(email));
    await page.getByText("Email verified").waitFor();
    await auth("sign-in/email", { email, password });
    return page;
  }
  const artist = await signin("artist"),
    buyer = await signin("buyer");
  const admin = await sql(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('Staff','staff@example.org','admin',true) RETURNING id",
  );
  const art = await sql(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock) SELECT id,'Evening sea','','Ink','/art/coast.svg',3100,1 FROM users WHERE role='artist' RETURNING id",
  );
  const open = async (page) => {
    await page.goto(page === artist ? "/dashboard/artist" : "/dashboard/user");
    await page.locator(".member-balance").waitFor();
  };
  const see = async (page, text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  const click = async (page, name) =>
    page.getByRole("button", { name, exact: true }).click();
  let imageAttempts = 0;
  await artist.route("**/art/coast.svg", (route) =>
    ++imageAttempts === 1 ? route.abort("timedout") : route.continue(),
  );
  await open(artist);
  await artist.waitForFunction(
    () => document.querySelector(".member-work img")?.naturalWidth > 0,
  );
  assert.equal(imageAttempts, 2);
  await see(artist, "1 in stock");
  await artist.getByLabel("Search artworks").fill("abstract");
  await see(artist, "No matching artwork.");
  await artist.getByLabel("Search artworks").fill("ink");
  await see(artist, "1 in stock");
  await click(artist, "+ New artwork");
  await artist.getByLabel("Title", { exact: true }).fill("Draft");
  await click(artist, "Hide form");
  await click(artist, "+ New artwork");
  assert.equal(
    await artist.getByLabel("Title", { exact: true }).inputValue(),
    "Draft",
  );
  await open(buyer);
  await see(buyer, "3 remaining");
  await buyer.goto("/artworks/" + art.id);
  await click(buyer, "Buy Now");
  await click(buyer, "Continue to Stripe");
  await see(buyer, "Payment pending");
  await open(artist);
  await see(artist, "1 reserved · 0 available");
  assert.equal(await artist.getByRole("button", { name: "Remove" }).count(), 0);
  await payments.settle(
    {
      ...session,
      status: "complete",
      payment_status: "paid",
      payment_intent: "pi_member",
    },
    "evt_member",
  );
  await click(buyer, "Check again");
  await see(buyer, "Payment confirmed");
  for (const page of [buyer, artist]) {
    await open(page);
    await page.locator(".member-balance").getByText("$31.00").waitFor();
    await page
      .locator("#orders tbody")
      .getByText("Paid", { exact: true })
      .waitFor();
    await see(page, page === buyer ? "2 remaining" : "Sold");
  }
  assert.equal(await buyer.locator(".member-gallery article").count(), 1);
  assert.equal(
    await artist.getByRole("link", { name: "Edit", exact: true }).count(),
    0,
  );
  assert.equal(
    await requestRefund(payments, session.metadata.hold, admin.id),
    "succeeded",
  );
  for (const page of [buyer, artist]) {
    await open(page);
    await page.locator(".member-balance").getByText("$0.00").waitFor();
    await see(page, page === buyer ? "3 remaining" : "1 in stock");
    await page.getByLabel("Order status").selectOption("paid");
    await see(page, "No matching orders.");
    await page.getByLabel("Order status").selectOption("refunded");
    await page.locator("#orders tbody").getByText("Refunded").waitFor();
    for (const width of [320, 390, 768, 1360]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
  assert.equal(await buyer.locator(".member-gallery article").count(), 0);
});
