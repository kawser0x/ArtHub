import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
test("purchase flow verifies payment before showing a receipt and supports buyer comments", async (t) => {
  const { browser, origin, inbox, db } = await authPreview(t);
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
  const {
    rows: [artist],
  } = await db.pool.query(
    "INSERT INTO users(name,email,role) VALUES ('Painter','painter@test.org','artist') RETURNING id",
  );
  const {
    rows: [art],
  } = await db.pool.query(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock) VALUES ($1,'Ocean','','Ink','/art/coast.svg',2901,1) RETURNING id",
    [artist.id],
  );
  const keys = [];
  let status = "pending";
  const order = {
    artworkId: art.id,
    id: "test",
    title: "Ocean",
    amount: 2901,
    url: origin + "/checkout/cancel?checkout=test",
  };
  await page.route("**/api/checkout", (r) => {
    const req = r.request();
    assert.deepEqual(req.postDataJSON(), { artworkId: art.id });
    keys.push(req.headers()["idempotency-key"]);
    return keys.length === 1
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({ json: { ...order, status } });
  });
  await page.route("**/api/checkout/test", (r) =>
    r.fulfill({ json: { ...order, status } }),
  );
  let items = [];
  await page.route("**/api/artworks/*/comments*", (r) => {
    if (r.request().method() === "POST")
      items = [
        {
          ...r.request().postDataJSON(),
          id: "one",
          mine: true,
          author: "Collector",
          createdAt: new Date().toISOString(),
        },
      ];
    return r.fulfill({
      json: { items, purchased: status === "paid", more: false },
    });
  });
  await page.route("**/api/comments/one", (r) => {
    if (r.request().method() === "PATCH")
      items[0].body = r.request().postDataJSON().body;
    else items = [];
    return r.fulfill({ status: 204 });
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const heading = (name) =>
    page.getByRole("heading", { name, exact: true }).waitFor();
  await page.goto("/artworks/" + art.id);
  await click("Buy Now");
  await heading("Order summary");
  await click("Continue to Stripe");
  await click("Retry checkout");
  await heading("Checkout canceled");
  assert.ok(keys[0] && keys[0] === keys[1]);
  await page.goto("/checkout/return?checkout=test&paid=true");
  await heading("Payment pending");
  status = "paid";
  await click("Check again");
  await heading("Payment confirmed");
  await page.route("**/api/me/purchases", (r) =>
    r.fulfill({
      json: {
        totalCents: 2901,
        items: [
          {
            ...order,
            artwork: art.id,
            counterpart: "Painter",
            image_url: "/art/coast.svg",
            visible: true,
            purchased_at: new Date().toISOString(),
          },
        ],
      },
    }),
  );
  await page.getByRole("link", { name: "Purchase history" }).click();
  await page.locator("tbody").getByText("$29.01").waitFor();
  await page.locator("article").getByText("Ocean").click();
  await page.getByLabel("Your comment").fill("Wonderful");
  await click("Post comment");
  await click("Edit comment");
  await page.getByLabel("Edit comment").fill("Excellent");
  await click("Save comment");
  await page.getByText("Excellent").waitFor();
  await click("Delete comment");
  await click("Delete");
  await page.getByText("No comments yet.").waitFor();
});
