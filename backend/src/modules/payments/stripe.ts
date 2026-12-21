import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { syncRefund } from "./refunds.js";
import type { Pool, PoolClient } from "pg";
import { atomic, prices, type Plan, type Hold } from "./ledger.js";

export function configured(pool: Pool, base: string, env: NodeJS.ProcessEnv) {
  const {
    STRIPE_SECRET_KEY: key,
    STRIPE_WEBHOOK_SECRET: secret,
    STRIPE_PRO_PRICE_ID: pro,
    STRIPE_PREMIUM_PRICE_ID: premium,
  } = env;
  if (!key && !secret && !pro && !premium) return;
  if (!key || !secret || !pro || !premium || pro === premium)
    throw Error("Configure all four Stripe settings with distinct price IDs");
  return new Payments(
    pool,
    new Stripe(key, { timeout: 8000, maxNetworkRetries: 1 }),
    base,
    secret,
    { pro, premium },
  );
}
export class Payments {
  constructor(
    readonly pool: Pool,
    readonly stripe: Stripe,
    readonly base: string,
    readonly secret: string,
    readonly ids: Record<Plan, string>,
  ) {}
  async start(h: Hold) {
    if (h.session_id || h.status !== "pending") return h;
    const metadata = { hold: h.id, buyer: h.buyer };
    const path = h.pack_size
      ? "/dashboard/artist"
      : h.plan
        ? "/dashboard/subscription"
        : "/checkout";
    const line = h.plan
      ? { price: this.ids[h.plan] }
      : {
          price_data: {
            currency: "usd",
            unit_amount: h.amount,
            product_data: { name: h.label },
          },
        };
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: h.plan ? "subscription" : "payment",
        allowed_payment_method_types: ["card"],
        ...(h.pack_size ? { adaptive_pricing: { enabled: false } } : {}),
        client_reference_id: h.buyer,
        metadata,
        ...(h.plan ? { subscription_data: { metadata } } : {}),
        line_items: [{ quantity: 1, ...line }],
        expires_at: Math.floor(h.expires_at.getTime() / 1000),
        success_url:
          this.base +
          path +
          (h.pack_size
            ? "?pack="
            : h.plan
              ? "?checkout="
              : "/return?checkout=") +
          h.id,
        cancel_url:
          this.base +
          path +
          (h.pack_size
            ? "?packCancel="
            : h.plan
              ? "?cancel="
              : "/cancel?checkout=") +
          h.id,
      },
      { idempotencyKey: h.id },
    );
    if (session.amount_total !== h.amount || session.currency !== "usd") {
      await this.stripe.checkout.sessions.expire(session.id);
      throw Error("Stripe price mismatch");
    }
    const {
      rows: [saved],
    } = await this.pool.query<Hold>(
      "UPDATE checkout_holds SET session_id=$2,url=$3 WHERE id=$1 AND (session_id IS NULL OR session_id=$2) RETURNING *",
      [h.id, session.id, session.url],
    );
    return saved;
  }
  async syncSubscription(
    db: PoolClient,
    id: string,
    buyer: string,
    initial?: Plan,
  ) {
    const sub = await this.stripe.subscriptions.retrieve(id, {
      expand: ["latest_invoice"],
    });
    const item = sub.items.data[0];
    const plan =
      item.price.id === this.ids.pro
        ? "pro"
        : item.price.id === this.ids.premium
          ? "premium"
          : null;
    if (
      sub.metadata.buyer !== buyer ||
      !plan ||
      (initial && initial !== plan) ||
      sub.items.data.length !== 1 ||
      item.quantity !== 1 ||
      item.price.currency !== "usd" ||
      item.price.unit_amount !== prices[plan] ||
      item.price.recurring?.interval !== "month" ||
      item.price.recurring.interval_count !== 1 ||
      typeof sub.customer !== "string"
    )
      throw Error("Invalid subscription");
    const invoice = sub.latest_invoice;
    const paid =
      invoice &&
      typeof invoice !== "string" &&
      invoice.status === "paid" &&
      invoice.currency === "usd" &&
      invoice.amount_paid === prices[plan];
    if (initial && sub.status === "active" && !paid)
      throw Error("Invoice not settled");
    const status = sub.status === "active" && !paid ? "past_due" : sub.status;
    const scheduled =
      !["canceled", "incomplete_expired"].includes(status) &&
      (sub.cancel_at_period_end || !!sub.cancel_at);
    const {
      rows: [previous],
    } = await db.query(
      "SELECT status,cancel_pending,last_paid_plan FROM subscriptions WHERE provider_id=$1 FOR UPDATE",
      [id],
    );
    const result = await db.query(
      `INSERT INTO subscriptions(buyer,customer,provider_id,plan,status,period_start,period_end,cancel_pending)
 VALUES ($1,$2,$3,$4,$5,to_timestamp($6),to_timestamp($7),$8)
 ON CONFLICT(buyer) DO UPDATE SET customer=excluded.customer,provider_id=excluded.provider_id,plan=excluded.plan,status=excluded.status,period_start=excluded.period_start,period_end=excluded.period_end,cancel_pending=excluded.cancel_pending
 WHERE subscriptions.provider_id=excluded.provider_id OR ($9 AND subscriptions.status IN ('canceled','incomplete_expired'))`,
      [
        buyer,
        sub.customer,
        id,
        plan,
        status,
        item.current_period_start,
        item.current_period_end,
        scheduled,
        !!initial,
      ],
    );
    if (!result.rowCount) return;
    const notify = async (
      key: string,
      kind: "upgraded" | "renewed" | "cancel_scheduled" | "canceled",
      effective: number,
    ) => {
      await db.query(
        `INSERT INTO billing_emails(invoice,kind,provider_id,period_start,plan_name,effective_at)
         VALUES ($1,$2,$3,to_timestamp($4),$5,to_timestamp($6)) ON CONFLICT DO NOTHING`,
        [key, kind, id, item.current_period_start, plan, effective],
      );
    };
    // The locked state transition deduplicates retries, including an undo and
    // a fresh cancellation within the same billing period.
    if (previous?.cancel_pending && !scheduled) {
      await db.query(
        "UPDATE billing_emails SET next_attempt=NULL WHERE provider_id=$1 AND kind='cancel_scheduled' AND next_attempt IS NOT NULL",
        [id],
      );
    }
    if (scheduled && !previous?.cancel_pending) {
      await notify(
        id + ":" + randomUUID(),
        "cancel_scheduled",
        sub.cancel_at ?? item.current_period_end,
      );
    }
    if (status === "canceled" && previous && previous.status !== "canceled") {
      await notify(
        id,
        "canceled",
        sub.ended_at ?? sub.canceled_at ?? item.current_period_end,
      );
    }
    if (paid) {
      const payment = await db.query(
        "INSERT INTO payment_transactions(payment_id,buyer,amount,currency) VALUES($1,$2,$3,'usd') ON CONFLICT(payment_id) DO NOTHING",
        [invoice.id, buyer, invoice.amount_paid],
      );
      if (status !== "active" || !payment.rowCount) return;
      // A pending plan switch can change the Stripe item before the invoice is paid.
      await db.query(
        "UPDATE subscriptions SET last_paid_plan=$2 WHERE provider_id=$1",
        [id, plan],
      );
      const recovery = await db.query(
        `INSERT INTO billing_emails(invoice,kind,provider_id,period_start)
         SELECT invoice,'recovered',provider_id,to_timestamp($3) FROM billing_emails
         WHERE invoice=$1 AND kind='failed' AND provider_id=$2 ON CONFLICT DO NOTHING`,
        [invoice.id, id, item.current_period_start],
      );
      if (recovery.rowCount) return;
      if (
        !previous?.last_paid_plan ||
        (previous.last_paid_plan === "pro" && plan === "premium")
      )
        await notify(invoice.id, "upgraded", item.current_period_end);
      else if (invoice.billing_reason === "subscription_cycle")
        await notify(invoice.id, "renewed", item.current_period_end);
      return;
    }
    // An open invoice before Stripe's first charge is not a failed payment.
    if (
      invoice &&
      typeof invoice !== "string" &&
      invoice.billing_reason === "subscription_cycle" &&
      ["past_due", "unpaid"].includes(sub.status) &&
      invoice.status === "open" &&
      invoice.attempt_count > 0
    ) {
      await db.query(
        `INSERT INTO billing_emails(invoice,kind,provider_id,period_start)
         VALUES ($1,'failed',$2,to_timestamp($3)) ON CONFLICT DO NOTHING`,
        [invoice.id, id, item.current_period_start],
      );
    }
  }
  async settle(s: Stripe.Checkout.Session, eventId: string) {
    if (!s.metadata?.hold) return;
    const hold = s.metadata.hold;
    await atomic(this.pool, async (db) => {
      if (
        !(
          await db.query(
            "INSERT INTO processed_events(id) VALUES($1) ON CONFLICT DO NOTHING",
            [eventId],
          )
        ).rowCount
      )
        return;
      const {
        rows: [h],
      } = await db.query<Hold>(
        "SELECT * FROM checkout_holds WHERE id=$1 FOR UPDATE",
        [hold],
      );
      if (
        !h ||
        h.buyer !== s.client_reference_id ||
        s.metadata?.buyer !== h.buyer ||
        (h.session_id && h.session_id !== s.id) ||
        s.mode !== (h.plan ? "subscription" : "payment")
      )
        throw Error("Session mismatch");
      if (h.status !== "pending") return;
      if (s.status === "expired") {
        if (h.artwork)
          await db.query("UPDATE artworks SET held=held-1 WHERE id=$1", [
            h.artwork,
          ]);
        await db.query(
          "UPDATE checkout_holds SET status='expired',url=NULL WHERE id=$1",
          [h.id],
        );
        return;
      }
      if (s.status !== "complete" || s.payment_status !== "paid") return;
      if (s.amount_total !== h.amount || s.currency !== "usd")
        throw Error("Payment mismatch");
      if (h.pack_size) {
        if (typeof s.payment_intent !== "string")
          throw Error("Missing payment");
        await db.query(
          "INSERT INTO payment_transactions(payment_id,buyer,pack_order,amount,currency) VALUES($1,$2,$3,$4,'usd')",
          [s.payment_intent, h.buyer, h.id, h.amount],
        );
        await db.query(
          "INSERT INTO billing_emails(invoice,kind) VALUES($1,'pack') ON CONFLICT DO NOTHING",
          [s.payment_intent],
        );
      } else if (h.artwork) {
        if (typeof s.payment_intent !== "string")
          throw Error("Missing payment");
        await db.query(
          "UPDATE artworks SET held=held-1,stock=stock-1,sold_original=NOT is_print,updated_at=now() WHERE id=$1",
          [h.artwork],
        );
        await db.query(
          "INSERT INTO purchases(id,buyer,artwork,reserved_at,artist,image_url,category) SELECT h.id,h.buyer,h.artwork,h.created_at,a.artist,a.image_url,a.category FROM checkout_holds h JOIN artworks a ON a.id=h.artwork WHERE h.id=$1",
          [h.id],
        );
        await db.query(
          "INSERT INTO payment_transactions(payment_id,buyer,purchase,amount,currency) VALUES($1,$2,$3,$4,'usd')",
          [s.payment_intent, h.buyer, h.id, h.amount],
        );
        // Commit both deliveries with the purchase. Each recipient retries independently.
        await db.query(
          `INSERT INTO billing_emails(invoice,kind) VALUES ($1,'purchase'),($1,'sale')
           ON CONFLICT DO NOTHING`,
          [s.payment_intent],
        );
      } else {
        if (typeof s.subscription !== "string")
          throw Error("Missing subscription");
        await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [
          h.buyer,
        ]);
        if (!h.plan) throw Error("Missing plan");
        await this.syncSubscription(db, s.subscription, h.buyer, h.plan);
      }
      await db.query(
        "UPDATE checkout_holds SET status='paid',url=NULL,session_id=$2 WHERE id=$1",
        [h.id, s.id],
      );
    });
  }
  async refresh(id: string, eventId?: string) {
    await atomic(this.pool, async (db) => {
      const {
        rows: [row],
      } = await db.query(
        "SELECT buyer FROM subscriptions WHERE provider_id=$1 FOR UPDATE",
        [id],
      );
      if (!row) return;
      if (
        eventId &&
        !(
          await db.query(
            "INSERT INTO processed_events(id) VALUES($1) ON CONFLICT DO NOTHING",
            [eventId],
          )
        ).rowCount
      )
        return;
      await this.syncSubscription(db, id, row.buyer);
    });
  }
  async process(e: Stripe.Event) {
    switch (e.type) {
      case "refund.created":
      case "refund.updated":
      case "refund.failed": {
        const request = e.data.object.metadata?.arthub_refund;
        if (
          request &&
          /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(request)
        )
          await syncRefund(this, request, e.data.object.id);
        return;
      }
      case "checkout.session.completed":
      case "checkout.session.expired":
      case "checkout.session.async_payment_succeeded":
        return this.settle(e.data.object, e.id);
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.created":
        return this.refresh(e.data.object.id, e.id);
      case "invoice.paid":
      case "invoice.payment_failed": {
        const sub = e.data.object.parent?.subscription_details?.subscription;
        if (typeof sub === "string") await this.refresh(sub, e.id);
      }
    }
  }
  async reconcile() {
    const pending = await this.pool.query(
      "SELECT request_id FROM artwork_refunds WHERE status='pending'",
    );
    for (const row of pending.rows)
      await syncRefund(this, row.request_id).catch(() =>
        console.warn("Refund sync deferred"),
      );
    const { rows } = await this.pool.query<Hold>(
      "SELECT * FROM checkout_holds WHERE status='pending' ORDER BY expires_at",
    );
    for (const row of rows) {
      try {
        if (!row.session_id && row.expires_at.getTime() <= Date.now()) {
          // A network timeout may have hidden a successful create. Search the provider before releasing.
          const until = Math.floor(row.expires_at.getTime() / 1000);
          let found = false;
          for await (const s of this.stripe.checkout.sessions.list({
            created: { gte: until - 2400, lte: until },
            limit: 100,
          })) {
            if (s.metadata?.hold !== row.id) continue;
            found = true;
            await this.pool.query(
              "UPDATE checkout_holds SET session_id=$2 WHERE id=$1",
              [row.id, s.id],
            );
            break;
          }
          if (!found)
            await atomic(this.pool, async (db) => {
              const released = await db.query(
                "UPDATE checkout_holds SET status='expired' WHERE id=$1 AND session_id IS NULL AND status='pending' RETURNING artwork",
                [row.id],
              );
              if (released.rowCount && row.artwork)
                await db.query("UPDATE artworks SET held=held-1 WHERE id=$1", [
                  row.artwork,
                ]);
            });
          continue;
        }
        const h = await this.start(row);
        if (!h.session_id) continue;
        const s = await this.stripe.checkout.sessions.retrieve(h.session_id);
        if (s.status === "expired" || s.payment_status === "paid")
          await this.settle(s, "sync:" + s.id + ":" + s.status);
      } catch {
        console.warn("Checkout requires reconciliation", row.id);
      }
    }
    const subs = await this.pool.query(
      "SELECT provider_id FROM subscriptions WHERE status NOT IN ('canceled','incomplete_expired') AND period_end<=now()",
    );
    for (const sub of subs.rows)
      await this.refresh(sub.provider_id).catch(() =>
        console.warn("Billing reconciliation deferred"),
      );
  }
}
