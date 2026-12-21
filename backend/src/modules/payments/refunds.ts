import Stripe from "stripe";
import { atomic } from "./ledger.js";
import type { Payments } from "./stripe.js";

// Persist the attempt before contacting Stripe. Network retries reuse the same key.
export async function requestRefund(
  service: Payments,
  purchase: string,
  actor: string,
) {
  const attempt = await atomic(service.pool, async (db) => {
    const order = await db.query(
      `SELECT h.status FROM checkout_holds h JOIN payment_transactions t ON t.purchase=h.id
       WHERE h.id=$1 AND h.artwork IS NOT NULL AND h.amount=t.amount
       AND EXISTS(SELECT 1 FROM users WHERE id=$2 AND role='admin' AND email_verified FOR SHARE)
       FOR UPDATE OF h`,
      [purchase, actor],
    );
    if (!order.rowCount) return;
    if (order.rows[0].status === "refunded") return "succeeded";
    if (order.rows[0].status !== "paid") return;
    const result = await db.query(
      `INSERT INTO artwork_refunds(purchase,actor) VALUES($1,$2)
       ON CONFLICT(purchase) DO UPDATE SET actor=$2,request_id=gen_random_uuid(),
       stripe_id=NULL,status='pending',requested_at=now(),completed_at=NULL
       WHERE artwork_refunds.status='failed' RETURNING request_id`,
      [purchase, actor],
    );
    if (!result.rowCount) return "pending";
    await db.query(
      `INSERT INTO admin_audit(actor,action,target,previous,current_value)
      VALUES($1,'refund',$2,'Paid','Refund requested')`,
      [actor, purchase],
    );
    return result.rows[0].request_id as string;
  });
  if (!attempt || attempt === "pending" || attempt === "succeeded")
    return attempt;
  return syncRefund(service, attempt);
}

export async function syncRefund(
  service: Payments,
  request: string,
  eventRefund?: string,
) {
  const {
    rows: [row],
  } = await service.pool.query(
    `SELECT r.*,t.payment_id,t.amount,t.currency FROM artwork_refunds r
     JOIN payment_transactions t ON t.purchase=r.purchase WHERE r.request_id=$1`,
    [request],
  );
  if (!row || row.status !== "pending") return row?.status;
  const id = row.stripe_id ?? eventRefund;
  let refund: Stripe.Refund;
  try {
    refund = id
      ? await service.stripe.refunds.retrieve(id)
      : await service.stripe.refunds.create(
          {
            payment_intent: row.payment_id,
            amount: row.amount,
            metadata: { arthub_refund: request },
          },
          { idempotencyKey: request },
        );
  } catch (error) {
    // A timeout can hide a successful refund. Keep the request for reconciliation.
    if (
      id ||
      !(error instanceof Stripe.errors.StripeInvalidRequestError) ||
      error.code === "charge_already_refunded"
    )
      throw error;
    await service.pool.query(
      "UPDATE artwork_refunds SET status='failed' WHERE request_id=$1 AND status='pending' AND stripe_id IS NULL",
      [request],
    );
    return "failed";
  }
  if (
    refund.payment_intent !== row.payment_id ||
    refund.currency !== row.currency ||
    refund.amount !== row.amount ||
    refund.metadata?.arthub_refund !== request
  )
    throw Error("Refund mismatch");
  const status =
    refund.status === "succeeded"
      ? "succeeded"
      : refund.status === "failed" || refund.status === "canceled"
        ? "failed"
        : "pending";
  return atomic(service.pool, async (db) => {
    const {
      rows: [hold],
    } = await db.query(
      "SELECT status,artwork FROM checkout_holds WHERE id=$1 FOR UPDATE",
      [row.purchase],
    );
    if (hold.status === "refunded") return "succeeded";
    const changed = await db.query(
      `UPDATE artwork_refunds SET status=$2,stripe_id=$3,
      completed_at=CASE WHEN $2='succeeded' THEN now() END
      WHERE request_id=$1 AND status='pending' AND (stripe_id IS NULL OR stripe_id=$3)`,
      [request, status, refund.id],
    );
    if (!changed.rowCount)
      return (
        await db.query("SELECT status FROM artwork_refunds WHERE purchase=$1", [
          row.purchase,
        ])
      ).rows[0].status;
    if (status !== "pending")
      await db.query(
        `INSERT INTO admin_audit(actor,action,target,previous,current_value)
      VALUES($1,'refund',$2,'Refund requested',$3)`,
        [
          row.actor,
          row.purchase,
          status === "succeeded" ? "Refunded" : "Refund failed",
        ],
      );
    if (status === "succeeded") {
      if (hold.status !== "paid") throw Error("Order not paid");
      await db.query(
        "UPDATE checkout_holds SET status='refunded' WHERE id=$1",
        [row.purchase],
      );
      await db.query(
        "UPDATE artworks SET stock=stock+1,sold_original=false,updated_at=now() WHERE id=$1",
        [hold.artwork],
      );
      await db.query(
        "INSERT INTO billing_emails(invoice,kind) VALUES($1,'refunded') ON CONFLICT DO NOTHING",
        [refund.id],
      );
    }
    return status;
  });
}
