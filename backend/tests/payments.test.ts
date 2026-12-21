import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import Stripe from "stripe";
import { Pool } from "pg";
import { applyLocalSchema } from "../src/db/local-schema.js";
import { createApp } from "../src/app.js";
import type { Identity } from "../src/auth/better-auth.js";
import { Payments } from "../src/modules/payments/stripe.js";
import { deliverBillingEmails } from "../src/modules/payments/email.js";
import { deliverPublicationEmails } from "../src/modules/artworks/email.js";
import { reserve, freeCycle } from "../src/modules/payments/ledger.js";

test("free anniversaries clamp and recover the original date", () => {
  const anchor = new Date("2024-01-31T12:00:00Z");
  const dates = (when: string) =>
    freeCycle(anchor, new Date(when)).map((d) => d.toISOString());
  assert.equal(dates("2024-02-29T11:59:59Z")[1], "2024-02-29T12:00:00.000Z");
  assert.deepEqual(dates("2024-02-29T12:00:00Z"), [
    "2024-02-29T12:00:00.000Z",
    "2024-03-31T12:00:00.000Z",
  ]);
});
test("checkout races, signed webhook rollback, reconciliation and subscriptions", async (t) => {
  const pg = new PGlite();
  await applyLocalSchema(pg);
  const socket = new PGLiteSocketServer({
    db: pg,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 8,
  });
  await socket.start();
  const pool = new Pool({
    connectionString:
      "postgresql://postgres@" + socket.getServerConn() + "/postgres",
    max: 4,
  });
  const stripe = new Stripe("sk_test_fixture");
  const secret = "whsec_fixture";
  const svc = new Payments(pool, stripe, "https://example.org", secret, {
    pro: "price_pro",
    premium: "price_premium",
  });
  const {
    rows: [a, b, c],
  } = await pool.query(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('A','a@test.org','buyer',true),('B','b@test.org','buyer',true),('C','c@test.org','artist',true) RETURNING id",
  );
  const {
    rows: [original, print, self],
  } = await pool.query(
    "INSERT INTO artworks(artist,title,description,category,image_url,price_cents,stock,is_print) VALUES ($1,'Original','','Ink','url',2901,1,false),($1,'Print','','Ink','url',2901,20,true),($2,'Self','','Ink','url',2901,1,false) RETURNING id",
    [c.id, a.id],
  );
  let viewer = a.id;
  const identity = {
    handler: () => {},
    consumeLink: () => {},
    resolve: async () => viewer,
  } as unknown as Identity;
  const server = createApp(
    (s, args) => pool.query(s, args),
    undefined,
    identity,
    undefined,
    svc,
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await pool.end();
    await socket.stop();
    await pg.close();
  });
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const base = "http://127.0.0.1:" + addr.port + "/api";
  const post = (body: object, key = "request1", path = "/checkout") =>
    fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify(body),
    });
  const summary = async () => (await fetch(base + "/me/subscription")).json();
  let calls = 0;
  t.mock.method(
    stripe.checkout.sessions,
    "create",
    async (
      params: Stripe.Checkout.SessionCreateParams,
      opts: { idempotencyKey: string },
    ) => {
      calls++;
      assert.equal(params.metadata?.hold, opts.idempotencyKey);
      if (params.client_reference_id === c.id) {
        const amount = params.line_items?.[0].price_data?.unit_amount;
        assert.equal(params.mode, "payment");
        assert.match(params.success_url!, /dashboard\/artist\?pack=/);
        return {
          id: "cs_pack_" + amount,
          url: "https://checkout.stripe.com/example",
          amount_total: amount,
          currency: "usd",
        };
      }
      assert.equal(params.client_reference_id, a.id);
      if (params.mode === "payment")
        assert.equal(params.line_items?.[0].price_data?.unit_amount, 2901);
      else assert.equal(params.line_items?.[0].price, "price_pro");
      return {
        id: "cs_" + calls,
        url: "https://checkout.stripe.com/example",
        amount_total: params.mode === "payment" ? 2901 : 999,
        currency: "usd",
      };
    },
  );
  const target = { artworkId: original.id };
  assert.equal((await post({ ...target, amount: 1 })).status, 400);
  assert.equal((await post({ artworkId: self.id })).status, 409);
  const first = await (await post(target)).json();
  assert.equal(first.amount, 2901);
  assert.equal((await (await post(target)).json()).id, first.id);
  assert.equal(calls, 1);
  assert.equal(await reserve(pool, b.id, "compete1", target), null);
  const session = {
    id: "cs_1",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    payment_intent: "pi_1",
    currency: "usd",
    amount_total: 2901,
    metadata: { buyer: a.id, hold: first.id },
    client_reference_id: a.id,
  };
  async function send(
    object: object,
    id = "evt_paid",
    valid = true,
    type = "checkout.session.completed",
  ) {
    const payload = JSON.stringify({ type, id, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: valid ? secret : "wrong",
    });
    return (
      await fetch(base + "/webhooks/stripe", {
        method: "POST",
        headers: {
          "stripe-signature": signature,
          "content-type": "application/json",
        },
        body: payload,
      })
    ).status;
  }
  assert.equal(await send(session, "invalid", false), 400);
  assert.equal(await send({ ...session, currency: "eur" }), 500);
  assert.equal(await send({ ...session, amount_total: 1 }), 500);
  await pool.query(
    "ALTER TABLE payment_transactions ADD CONSTRAINT crash CHECK(false)",
  );
  assert.equal(await send(session), 500);
  assert.equal((await pool.query("SELECT * FROM purchases")).rowCount, 0);
  assert.equal((await pool.query("SELECT * FROM billing_emails")).rowCount, 0);
  await pool.query("ALTER TABLE payment_transactions DROP CONSTRAINT crash");
  assert.equal(
    await send({ ...session, payment_status: "unpaid" }, "evt_wait"),
    200,
  );
  assert.equal((await pool.query("SELECT * FROM billing_emails")).rowCount, 0);
  assert.equal(await send(session), 200);
  assert.equal(await send(session), 200);
  assert.equal(await send(session, "evt_duplicate"), 200);
  assert.equal(
    (await pool.query("SELECT * FROM payment_transactions")).rowCount,
    1,
  );
  assert.equal((await pool.query("SELECT * FROM purchases")).rowCount, 1);
  const receipts: { to: string; text: string; subject: string }[] = [];
  let deferArtist = true;
  const sendReceipts = () =>
    deliverBillingEmails(pool, "https://example.org", async (mail) => {
      if (mail.to === "c@test.org" && deferArtist)
        throw Error("SMTP unavailable");
      receipts.push(mail);
    });
  await Promise.all([sendReceipts(), sendReceipts()]);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].to, "a@test.org");
  assert.equal(receipts[0].subject, "ArtHub purchase confirmed");
  assert.match(receipts[0].text, /dashboard\/user#orders/);
  deferArtist = false;
  await pool.query(
    "UPDATE billing_emails SET next_attempt=now() WHERE kind='sale'",
  );
  await Promise.all([sendReceipts(), sendReceipts()]);
  assert.equal(receipts.length, 2);
  assert.equal(receipts[1].to, "c@test.org");
  assert.equal(receipts[1].subject, "ArtHub artwork sold");
  assert.match(receipts[1].text, /dashboard\/artist#orders/);
  for (const receipt of receipts) {
    assert.match(receipt.text, /Original/);
    assert.match(receipt.text, /\$29\.01 USD/);
    assert.ok(receipt.text.includes(first.id));
    assert.doesNotMatch(receipt.text, /@test.org/);
  }
  assert.equal((await post(target, "request2")).status, 409);
  const other = { artworkId: print.id };
  const hold = await (await post(other, "request3")).json();
  const races = await Promise.all(
    ["request4", "request5"].map((k) => reserve(pool, a.id, k, other)),
  );
  assert.equal(races.filter(Boolean).length, 1);
  assert.equal((await summary()).remaining, 0);
  t.mock.method(stripe.checkout.sessions, "retrieve", async (id: string) =>
    id === "cs_2"
      ? {
          ...session,
          id,
          status: "expired",
          payment_status: "unpaid",
          metadata: { buyer: a.id, hold: hold.id },
        }
      : { status: "open" },
  );
  await svc.reconcile();
  assert.equal((await summary()).remaining, 1);
  const last = await pool.query(
    "UPDATE artworks SET stock=held+1 WHERE id=$1 RETURNING id",
    [print.id],
  );
  assert(last.rowCount);
  const claims = await Promise.all(
    [a, b].map((u) => reserve(pool, u.id, "lastslot", other)),
  );
  assert.equal(claims.filter(Boolean).length, 1);
  const pro = await (
    await post({ plan: "pro" }, "plan_pro", "/subscriptions/checkout")
  ).json();
  const now = Math.floor(Date.now() / 1000);
  const sub = {
    metadata: { buyer: a.id },
    customer: "cus_1",
    status: "active",
    cancel_at_period_end: false,
    items: {
      data: [
        {
          quantity: 1,
          price: {
            id: "price_pro",
            currency: "usd",
            unit_amount: 999,
            recurring: { interval: "month", interval_count: 1 },
          },
          current_period_start: now - 100,
          current_period_end: now + 300,
        },
      ],
    },
    latest_invoice: {
      id: "in1",
      billing_reason: "subscription_create",
      attempt_count: 1,
      status: "paid",
      amount_paid: 999,
      currency: "usd",
    },
  };
  t.mock.method(stripe.subscriptions, "retrieve", async () => sub);
  assert.equal(
    await send(
      {
        ...session,
        id: "cs_" + calls,
        metadata: { buyer: a.id, hold: pro.id },
        mode: "subscription",
        subscription: "sub1",
        amount_total: 999,
      },
      "evt_pro",
    ),
    200,
  );
  assert.equal((await summary()).limit, 9);
  sub.latest_invoice.id = "in2";
  sub.latest_invoice.billing_reason = "subscription_cycle";
  sub.items.data[0].current_period_end += 300;
  await svc.refresh("sub1", "renew");
  await svc.refresh("sub1", "renew");
  assert.equal(
    (await pool.query("SELECT * FROM payment_transactions")).rowCount,
    3,
  );
  const messages: string[] = [];
  const deliver = () =>
    deliverBillingEmails(pool, "https://example.org", async (mail) => {
      assert.equal(mail.to, "a@test.org");
      assert.match(mail.text, /https:\/\/example.org\/dashboard\/subscription/);
      assert.match(mail.text, /ArtHub (Pro|Premium)/);
      if (!mail.subject.includes("cancel"))
        assert.match(
          mail.text,
          mail.text.includes("Premium") ? /\$19\.99/ : /\$9\.99/,
        );
      if (
        !["ArtHub payment failed", "ArtHub subscription restored"].includes(
          mail.subject,
        )
      )
        assert.match(mail.text, /GMT/);
      messages.push(mail.subject);
    });
  await deliver();
  assert.deepEqual(messages.sort(), [
    "ArtHub subscription renewed",
    "ArtHub subscription upgraded",
  ]);
  messages.length = 0;
  sub.latest_invoice.id = "in_retry";
  sub.latest_invoice.status = "open";
  sub.latest_invoice.amount_paid = 0;
  sub.status = "past_due";
  await svc.refresh("sub1", "fail");
  await svc.refresh("sub1", "fail_again");
  assert.equal((await summary()).limit, 3);
  await deliverBillingEmails(pool, "https://example.org", async () => {
    throw Error("SMTP unavailable");
  });
  await deliver();
  assert.equal(messages.length, 0);
  await pool.query(
    "UPDATE billing_emails SET next_attempt=now() WHERE invoice='in_retry'",
  );
  await Promise.all([deliver(), deliver()]);
  assert.deepEqual(messages, ["ArtHub payment failed"]);
  sub.latest_invoice.status = "paid";
  sub.latest_invoice.amount_paid = 999;
  sub.status = "active";
  await svc.refresh("sub1", "recover");
  await svc.refresh("sub1", "recover_again");
  await deliver();
  assert.deepEqual(messages, [
    "ArtHub payment failed",
    "ArtHub subscription restored",
  ]);
  messages.length = 0;
  sub.cancel_at_period_end = true;
  await svc.refresh("sub1", "scheduled");
  assert.equal((await summary()).cancelPending, true);
  sub.cancel_at_period_end = false;
  await svc.refresh("sub1", "undo");
  await deliver();
  assert.deepEqual(messages, []);
  sub.items.data[0].price.id = "price_premium";
  sub.items.data[0].price.unit_amount = 1999;
  sub.latest_invoice.id = "in3";
  sub.latest_invoice.status = "open";
  await svc.refresh("sub1", "upgrade_pending");
  await deliver();
  assert.deepEqual(messages, []);
  sub.latest_invoice.status = "paid";
  sub.latest_invoice.amount_paid = 1999;
  await svc.refresh("sub1", "upgraded");
  await svc.refresh("sub1", "upgraded_again");
  await deliver();
  assert.deepEqual(messages, ["ArtHub subscription upgraded"]);
  assert.equal((await summary()).remaining, null);
  sub.cancel_at_period_end = true;
  await svc.refresh("sub1", "scheduled_again");
  await svc.refresh("sub1", "scheduled_duplicate");
  await deliver();
  sub.status = "canceled";
  await svc.refresh("sub1", "cancel");
  await svc.refresh("sub1", "cancel_duplicate");
  await Promise.all([deliver(), deliver()]);
  assert.deepEqual(messages, [
    "ArtHub subscription upgraded",
    "ArtHub cancellation scheduled",
    "ArtHub subscription canceled",
  ]);
  assert.equal((await summary()).plan, "free");
  assert.equal((await summary()).cancelPending, false);
  const canceled = await pool.query(
    "SELECT cancel_pending FROM subscriptions WHERE provider_id='sub1'",
  );
  assert.equal(canceled.rows[0].cancel_pending, false);
  // Older records may still contain Stripe's historical cancellation flag.
  await pool.query(
    "UPDATE subscriptions SET cancel_pending=true WHERE provider_id='sub1'",
  );
  assert.equal((await summary()).cancelPending, false);
  const history = async (path: string) =>
    await (await fetch(base + "/me/" + path)).json();
  const purchases = await history("purchases");
  assert.equal(purchases.items.length, 1);
  assert.equal(purchases.totalCents, 2901);
  assert.equal(purchases.items[0].title, "Original");
  viewer = b.id;
  assert.equal((await history("purchases")).items.length, 0);
  assert.equal((await fetch(base + "/checkout/" + first.id)).status, 404);
  assert.equal((await fetch(base + "/me/sales")).status, 403);
  viewer = c.id;
  const sales = await history("sales");
  assert.equal(sales.totalCents, 2901);
  assert.equal(sales.items[0].counterpart, "A");
  assert.equal(sales.items.length, 1);
  const {
    rows: [another],
  } = await pool.query(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('D','d@test.org','artist',true) RETURNING id",
  );
  viewer = another.id;
  assert.deepEqual(await history("sales"), { items: [], totalCents: 0 });
  viewer = a.id;
  for (const route of [
    "users",
    "analytics",
    "audit",
    "transactions",
    "artworks",
  ])
    assert.equal((await fetch(base + "/admin/" + route)).status, 403);
  const {
    rows: [admin],
  } = await pool.query(
    "INSERT INTO users(name,email,role,email_verified) VALUES ('Admin','admin@test.org','admin',true) RETURNING id",
  );
  viewer = admin.id;
  const get = async (path: string) => {
    const r = await fetch(base + "/" + path);
    assert.equal(r.status, 200, path);
    return r.json();
  };
  const totals = await get("admin/analytics");
  assert.equal(totals.users, 5);
  assert.equal(totals.artists, 2);
  assert.equal(totals.sold, 1);
  assert.equal(totals.artwork, 2901);
  assert.equal(totals.revenue, 7897);
  assert.deepEqual(totals.categories, [
    { label: "Ink", units: 1, cents: 2901 },
  ]);
  assert.equal(totals.months[0].cents, 2901);
  assert.equal((await get("discovery")).artists[0].sales, 1);
  const payments = await get("admin/transactions?kind=artwork&q=pi_1");
  assert.equal(payments.items[0].id, "pi_1");
  const day = payments.items[0].created_at.slice(0, 10);
  assert.equal(
    (await get("admin/transactions?from=" + day + "&to=" + day)).items.length,
    5,
  );
  assert.equal(
    (await get("admin/transactions?kind=subscription")).items.length,
    4,
  );
  assert.equal(
    (await fetch(base + "/admin/transactions?from=2026-01-02&to=2026-01-01"))
      .status,
    400,
  );
  // A pending publication notice must not be sent after moderation.
  await pool.query(
    "INSERT INTO publication_emails(artwork,recipient) VALUES ($1,'artist'),($1,'admin')",
    [original.id],
  );
  const remove = async (path: string) =>
    (await fetch(base + path + original.id, { method: "DELETE" })).status;
  const removals = await Promise.all([
    remove("/admin/artworks/"),
    remove("/artworks/"),
  ]);
  assert.deepEqual(removals.sort(), [204, 404]);
  const archiveMessages: string[] = [];
  let offline = true;
  const notify = () =>
    deliverPublicationEmails(
      pool,
      "https://example.org",
      "admin@test.org",
      async (mail) => {
        if (offline) throw Error("SMTP unavailable");
        archiveMessages.push(mail.to + " " + mail.subject);
      },
    );
  await notify();
  offline = false;
  await notify();
  assert.equal(archiveMessages.length, 0);
  const retry = await pool.query(
    "UPDATE publication_emails SET next_attempt=now() WHERE event='archived' AND attempts=1 AND next_attempt>now()",
  );
  assert.equal(retry.rowCount, 1);
  await Promise.all([notify(), notify()]);
  await notify();
  assert.deepEqual(archiveMessages, [
    "c@test.org ArtHub archived your artwork",
  ]);
  assert.equal(
    (
      await pool.query(
        "SELECT 1 FROM publication_emails WHERE sent_at IS NOT NULL",
      )
    ).rowCount,
    1,
  );
  assert.equal((await get("admin/audit")).items[0].action, "archive");
  assert.deepEqual(await get("admin/analytics"), totals);
  assert.equal((await get("admin/transactions")).items.length, 5);
  const refund = () =>
    post({}, "refund01", "/admin/purchases/" + first.id + "/refund");
  viewer = a.id;
  assert.equal((await refund()).status, 403);
  viewer = admin.id;
  assert.equal(
    (await post({}, "refund02", "/admin/purchases/" + pro.id + "/refund"))
      .status,
    404,
  );
  let attempts = 0;
  const result = {
    id: "re_1",
    amount: 2901,
    currency: "usd",
    payment_intent: "pi_1",
    status: "pending",
    metadata: {},
  };
  t.mock.method(
    stripe.refunds,
    "create",
    async (
      input: Stripe.RefundCreateParams,
      options: Stripe.RequestOptions,
    ) => {
      assert.equal(input.amount, 2901);
      assert.equal(input.payment_intent, "pi_1");
      assert(input.metadata);
      assert.equal(options.idempotencyKey, input.metadata.arthub_refund);
      attempts++;
      result.metadata = input.metadata!;
      return result;
    },
  );
  t.mock.method(stripe.refunds, "retrieve", async () => result);
  const requests = await Promise.all([refund(), refund()]);
  const refundMessages: string[] = [];
  const deliverRefund = () =>
    deliverBillingEmails(pool, "https://example.org", async (mail) => {
      assert.equal(mail.to, "a@test.org");
      assert.match(mail.text, /\$29\.01 USD/);
      assert.ok(mail.text.includes(first.id));
      assert.match(mail.text, /https:\/\/example.org\/dashboard\/user#orders/);
      refundMessages.push(mail.subject);
    });
  await deliverRefund();
  assert.equal(refundMessages.length, 0);
  assert.deepEqual(
    requests.map((r) => r.status),
    [202, 202],
  );
  assert.equal(attempts, 1);
  assert.equal((await get("admin/analytics")).sold, 1);
  result.status = "failed";
  assert.equal(await send(result, "evt_failed", true, "refund.failed"), 200);
  await deliverRefund();
  assert.equal(refundMessages.length, 0);
  assert.equal((await get("admin/analytics")).sold, 1);
  result.status = "pending";
  assert.equal((await refund()).status, 202);
  result.status = "succeeded";
  await Promise.all(
    ["evt_re1", "evt_re2"].map(async (id) => {
      assert.equal(await send(result, id, true, "refund.updated"), 200);
    }),
  );
  assert.equal((await refund()).status, 200);
  await deliverBillingEmails(pool, "https://example.org", async () => {
    throw Error("SMTP unavailable");
  });
  const deferred = await pool.query(
    "UPDATE billing_emails SET next_attempt=now() WHERE kind='refunded' AND attempts=1 AND sent_at IS NULL AND next_attempt>now()",
  );
  assert.equal(deferred.rowCount, 1);
  await Promise.all([deliverRefund(), deliverRefund()]);
  await deliverRefund();
  assert.deepEqual(refundMessages, ["ArtHub refund confirmed"]);
  assert.equal(
    (
      await pool.query(
        "SELECT 1 FROM billing_emails WHERE sent_at IS NOT NULL AND next_attempt IS NULL",
      )
    ).rowCount,
    10,
  );
  assert.equal(attempts, 2);
  assert.equal((await get("admin/analytics")).sold, 0);
  assert.equal((await get("admin/analytics")).revenue, 4996);
  const refunded = await get("admin/transactions?q=original&refund=succeeded");
  assert.equal(refunded.items.length, 1);
  assert.equal(refunded.items[0].purchase, first.id);
  assert.equal(
    (await get("admin/transactions?refund=pending")).items.length,
    0,
  );
  assert.equal((await get("admin/users?role=artist")).items.length, 2);
  assert.equal((await fetch(base + "/admin/users?role=invalid")).status, 400);
  const restored = await pool.query(
    "SELECT stock,sold_original FROM artworks WHERE id=$1",
    [original.id],
  );
  assert.deepEqual(restored.rows, [{ stock: 1, sold_original: false }]);
  viewer = a.id;
  assert.equal((await summary()).used, 0);
  assert.equal((await history("purchases")).items[0].status, "refunded");
  assert.equal((await history("purchases")).totalCents, 0);
  const buyPack = (pack: number, key = "pack-key-" + pack) =>
    post({ pack }, key, "/publishing-packs/checkout");
  assert.equal((await buyPack(10)).status, 403);
  viewer = c.id;
  assert.equal((await buyPack(11)).status, 400);
  assert.equal(
    (
      await post(
        { pack: 10, amount: 1 },
        "fakeprice",
        "/publishing-packs/checkout",
      )
    ).status,
    400,
  );
  const quota = async () =>
    (await get("me/artworks?include=allowance")).allowance;
  const initial = (await quota()).remaining;
  const packReceipts: { to: string; subject: string; text: string }[] = [];
  const deliverPacks = () =>
    deliverBillingEmails(pool, "https://example.org", async (message) => {
      packReceipts.push(message);
    });
  let credits = 0;
  for (const [size, amount] of [
    [10, 5000],
    [20, 8000],
    [30, 10000],
  ]) {
    const order = await (await buyPack(size)).json();
    assert.equal(order.amount, amount);
    assert.equal((await (await buyPack(size)).json()).id, order.id);
    assert.equal((await quota()).remaining, initial + credits);
    viewer = another.id;
    assert.equal(
      (
        await post(
          {},
          "verifyorder",
          "/publishing-packs/" + order.id + "/verify",
        )
      ).status,
      404,
    );
    viewer = c.id;
    const paid = {
      ...session,
      id: "cs_pack_" + amount,
      amount_total: amount,
      payment_intent: "pi_pack_" + size,
      client_reference_id: c.id,
      metadata: { hold: order.id, buyer: c.id },
    };
    assert.equal(await send({ ...paid, amount_total: 1 }, "wrong" + size), 500);
    assert.equal(
      await send({ ...paid, payment_status: "unpaid" }, "unpaid" + size),
      200,
    );
    assert.equal((await quota()).remaining, initial + credits);
    const before = packReceipts.length;
    await deliverPacks();
    assert.equal(packReceipts.length, before);
    assert.equal(await send(paid, "paid" + size), 200);
    assert.equal(await send(paid, "paid" + size), 200);
    assert.equal(await send(paid, "again" + size), 200);
    credits += size;
    assert.equal((await quota()).remaining, initial + credits);
    if (size === 10) {
      await deliverBillingEmails(pool, "https://example.org", async () => {
        throw Error("SMTP unavailable");
      });
      await deliverPacks();
      assert.equal(packReceipts.length, before);
      assert.equal((await quota()).remaining, initial + credits);
      await pool.query(
        "UPDATE billing_emails SET next_attempt=now() WHERE kind='pack' AND attempts=1",
      );
    }
    await Promise.all([deliverPacks(), deliverPacks()]);
    await deliverPacks();
    assert.equal(packReceipts.length, before + 1);
    const receipt = packReceipts[before];
    assert.equal(receipt.to, "c@test.org");
    assert.equal(
      receipt.subject,
      `ArtHub publishing pack confirmed: ${size} artworks`,
    );
    assert.ok(receipt.text.includes(`$${(amount / 100).toFixed(2)} USD`));
    assert.ok(receipt.text.includes(`${size} additional artworks`));
    assert.ok(receipt.text.includes(order.id));
    assert.ok(
      receipt.text.includes("https://example.org/dashboard/artist#publishing"),
    );
  }
  viewer = admin.id;
  assert.equal((await get("admin/analytics")).packs, 23000);
  assert.equal((await get("admin/transactions?kind=pack")).items.length, 3);
  assert.equal(
    (
      await pool.query(
        "SELECT 1 FROM billing_emails WHERE kind IN ('purchase','sale')",
      )
    ).rowCount,
    2,
  );
  // Simulate an undelivered pair becoming obsolete after a full refund.
  await pool.query(
    "UPDATE billing_emails SET next_attempt=now(),sent_at=NULL WHERE kind IN ('purchase','sale')",
  );
  await sendReceipts();
  assert.equal(receipts.length, 2);
  assert.equal(
    (
      await pool.query(
        "SELECT 1 FROM billing_emails WHERE next_attempt IS NOT NULL",
      )
    ).rowCount,
    0,
  );
});
