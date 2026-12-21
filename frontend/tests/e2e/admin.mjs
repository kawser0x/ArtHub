import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
import { Payments } from "../../../backend/dist/src/modules/payments/stripe.js";
import { deliverPublicationEmails } from "../../../backend/dist/src/modules/artworks/email.js";

test("admin filters, moderation safeguards, refunds and revenue", async (t) => {
  let refunds = 0;
  const { browser, db, origin, inbox } = await authPreview(
    t,
    undefined,
    undefined,
    (pool, base) =>
      new Payments(
        pool,
        {
          refunds: {
            async create(input) {
              assert.equal(input.payment_intent, "pi_admin");
              assert.equal(input.amount, 2500);
              refunds++;
              return {
                ...input,
                id: "re_admin",
                status: "succeeded",
                currency: "usd",
              };
            },
          },
        },
        base,
        "test",
        {},
      ),
  );
  const ctx = await browser.newContext({ baseURL: origin });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  const sql = async (q, args) => (await db.pool.query(q, args)).rows[0];
  const email = "admin@example.org",
    password = "Example-123";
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
  await auth("sign-up/email", {
    email,
    password,
    name: "Operator",
    role: "buyer",
  });
  await page.goto(inbox.get(email));
  await page.getByText("Email verified").waitFor();
  await auth("sign-in/email", { email, password });
  for (const path of [
    "users",
    "artworks",
    "analytics",
    "transactions",
    "audit",
  ])
    assert.equal((await ctx.request.get("/api/admin/" + path)).status(), 403);
  const op = await sql(
    "UPDATE users SET role='admin' WHERE email=$1 RETURNING id",
    [email],
  );
  const buyer = await sql(
    "INSERT INTO users(name,email,role,email_verified) SELECT 'Reader '||i,'test'||i||'@example.org','buyer',true FROM generate_series(1,21) i RETURNING id",
  );
  const seller = await sql(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('Painter','artist@example.org','artist',true) RETURNING id",
  );
  const art = await sql(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock,sold_original) VALUES ($1,'Shoreline','','Ink','/art/coast.svg',2500,0,true) RETURNING id",
    [seller.id],
  );
  const held = await sql(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock,held) VALUES ($1,'Reserved work','','Ink','/art/coast.svg',2500,1,1) RETURNING id",
    [seller.id],
  );
  const order = await sql(
    "INSERT INTO checkout_holds(buyer,artwork,request_key,amount,label,status) VALUES ($1,$2,'paid_admin',2500,'Shoreline','paid') RETURNING id",
    [buyer.id, art.id],
  );
  await sql(
    "INSERT INTO purchases(id,buyer,artist,artwork,reserved_at,image_url,category) VALUES ($1,$2,$3,$4,now(),'/art/coast.svg','Ink')",
    [order.id, buyer.id, seller.id, art.id],
  );
  await sql(
    "INSERT INTO payment_transactions(payment_id,buyer,purchase,amount,currency,created_at) VALUES ('pi_admin',$1,$2,2500,'usd','2026-02-01T23:59:59Z'),('in_admin',$1,NULL,999,'usd','2026-02-02T00:00:00Z')",
    [buyer.id, order.id],
  );
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const click = async (name) => btn(name).click();
  const table = page.locator(".admin .table-scroll");
  const see = async (text) =>
    table.getByText(text, { exact: true }).first().waitFor();
  const stats = async (amount) =>
    page.locator(".admin-total").getByText(amount, { exact: true }).waitFor();
  await page.goto("/dashboard/admin");
  await stats("$34.99");
  await click("Users");
  await click("Next");
  await btn("Previous").waitFor();
  await click("Previous");
  await page.locator("[name=role]").selectOption("admin");
  await click("Apply filters");
  await see("Your account");
  assert.equal(await table.locator("tbody tr").count(), 1);
  assert.equal(
    (
      await ctx.request.patch("/api/admin/users/" + op.id + "/role", {
        headers: { origin },
        data: { role: "buyer" },
      })
    ).status(),
    404,
  );
  await click("Listings");
  await see("Reserved");
  assert.equal(
    (
      await ctx.request.delete("/api/admin/artworks/" + held.id, {
        headers: { origin },
      })
    ).status(),
    404,
  );
  await click("Remove");
  await click("Cancel");
  await table.getByRole("link", { name: /Shoreline/ }).waitFor();
  assert.equal(await db.prisma.publicationEmail.count(), 0);
  await click("Remove");
  await page.getByText(/artist will be notified by email/).waitFor();
  const archived = page.waitForResponse(
    (r) =>
      r.request().method() === "DELETE" &&
      r.url().endsWith("/admin/artworks/" + art.id),
  );
  await click("Remove listing");
  assert.equal((await archived).status(), 204);
  await table
    .getByRole("link", { name: /Shoreline/ })
    .waitFor({ state: "hidden" });
  assert.equal(
    (await ctx.request.get("/api/artworks/" + art.id)).status(),
    404,
  );
  assert.equal(
    (
      await ctx.request.delete("/api/admin/artworks/" + art.id, {
        headers: { origin },
      })
    ).status(),
    404,
  );
  const notices = [];
  const deliver = () =>
    deliverPublicationEmails(db.pool, origin, email, async (mail) => {
      notices.push(mail);
    });
  await deliver();
  await deliver();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].to, "artist@example.org");
  assert.match(notices[0].subject, /archived/);
  assert.ok(notices[0].text.includes("Shoreline"));
  assert.ok(notices[0].text.includes(art.id));
  assert.ok(notices[0].text.includes(origin + "/contact"));
  assert.equal((await ctx.request.get("/contact")).status(), 200);
  assert.equal(
    (
      await sql(
        "SELECT count(*)::int AS n FROM admin_audit WHERE action='archive' AND target=$1 AND actor=$2",
        [art.id, op.id],
      )
    ).n,
    1,
  );
  await click("Transactions");
  await see("pi_admin");
  await page.locator("[name=kind]").selectOption("subscription");
  await click("Apply filters");
  await see("in_admin");
  assert.equal(await table.locator("button").count(), 0);
  await click("Clear filters");
  await page.locator("[name=from]").fill("2026-02-02");
  await page.locator("[name=to]").fill("2026-02-01");
  await click("Apply filters");
  await page.getByText("Check the filter dates.", { exact: false }).waitFor();
  await page.locator("[name=from]").fill("2026-02-01");
  await page.locator("[name=q]").fill("Shoreline");
  await click("Apply filters");
  await see("pi_admin");
  assert.equal(await table.locator("tbody tr").count(), 1);
  await click("Refund");
  await click("Cancel");
  assert.equal(refunds, 0);
  await click("Refund");
  await click("Issue refund");
  await see("Refunded");
  assert.equal(refunds, 1);
  assert.equal(
    (await sql("SELECT stock FROM artworks WHERE id=$1", [art.id])).stock,
    1,
  );
  await click("Clear filters");
  await page.locator("[name=refund]").selectOption("succeeded");
  await click("Apply filters");
  await see("Refunded");
  assert.equal(await table.locator("tbody tr").count(), 1);
  await click("Overview");
  await stats("$9.99");
  await click("Refresh");
  await stats("$9.99");
  await click("Audit log");
  await page.getByText("Refund requested → Refunded").waitFor();
});
