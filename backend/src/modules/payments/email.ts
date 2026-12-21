import type { Pool } from "pg";
import { prices, type Plan } from "./ledger.js";

type Message = { to: string; subject: string; text: string };
type Job = {
  invoice: string;
  attempts: number;
  email: string | null;
} & (
  | { kind: "failed"; plan: Plan }
  | { kind: "recovered"; plan: Plan }
  | {
      kind: "upgraded" | "renewed" | "cancel_scheduled" | "canceled";
      plan: Plan;
      effective_at: Date;
    }
  | { kind: "refunded"; amount: number; purchase: string }
  | { kind: "purchase"; amount: number; purchase: string; label: string }
  | { kind: "sale"; amount: number; purchase: string; label: string }
  | { kind: "pack"; amount: number; purchase: string; pack_size: number }
);

function content(job: Job, base: string): Omit<Message, "to"> {
  if (job.kind === "pack") {
    const amount = "$" + (job.amount / 100).toFixed(2) + " USD";
    const studio = new URL("/dashboard/artist#publishing", base).href;
    return {
      subject: `ArtHub publishing pack confirmed: ${job.pack_size} artworks`,
      text: `We received your one-time payment of ${amount}. You can now publish ${job.pack_size} additional artworks.\n\nOrder: ${job.purchase}\n\nCheck your publishing balance in the artist dashboard:\n${studio}`,
    };
  }
  if (job.kind === "purchase" || job.kind === "sale") {
    const sale = job.kind === "sale";
    const title = job.label.replace(/\s+/g, " ").trim();
    const amount = "$" + (job.amount / 100).toFixed(2) + " USD";
    const history = new URL(
      sale ? "/dashboard/artist#orders" : "/dashboard/user#orders",
      base,
    ).href;
    const summary = sale
      ? `Your artwork “${title}” sold for ${amount}. This is the gross sale amount before fees.`
      : `Thank you for purchasing “${title}”. We received your payment of ${amount}.`;
    return {
      subject: sale ? "ArtHub artwork sold" : "ArtHub purchase confirmed",
      text: `${summary}\n\nOrder: ${job.purchase}\n\nView your ${sale ? "sales" : "purchase"} history:\n${history}`,
    };
  }
  if (job.kind === "refunded") {
    const amount = "$" + (job.amount / 100).toFixed(2);
    const history = new URL("/dashboard/user#orders", base).href;
    return {
      subject: "ArtHub refund confirmed",
      text: `We issued a full refund of ${amount} USD to your original payment method for artwork order ${job.purchase}. Your bank may take time to show the credit.\n\nView your purchase history:\n${history}`,
    };
  }
  const plan = job.plan === "pro" ? "Pro" : "Premium";
  const amount = "$" + (prices[job.plan] / 100).toFixed(2);
  const dashboard = new URL("/dashboard/subscription", base).href;
  if (job.kind !== "failed" && job.kind !== "recovered") {
    const date = job.effective_at.toUTCString();
    const notices = {
      upgraded: [
        "ArtHub subscription upgraded",
        `You upgraded to ArtHub ${plan}. We received ${amount} USD for the monthly plan. Your paid period ends on ${date}.`,
      ],
      renewed: [
        "ArtHub subscription renewed",
        `We received ${amount} USD for your ArtHub ${plan} renewal. Your new billing period ends on ${date}.`,
      ],
      cancel_scheduled: [
        "ArtHub cancellation scheduled",
        `Your ArtHub ${plan} subscription is scheduled to end on ${date}. It will not renew. You can review the cancellation in your billing dashboard.`,
      ],
      canceled: [
        "ArtHub subscription canceled",
        `Your ArtHub ${plan} subscription ended on ${date}. Your account has returned to the Free plan.`,
      ],
    };
    const [subject, text] = notices[job.kind];
    return { subject, text: text + "\n\n" + dashboard };
  }
  const failed = job.kind === "failed";
  const text = failed
    ? `We couldn't collect your ${amount} monthly payment for ArtHub ${plan}. Free purchase limits apply until payment succeeds.\n\nOpen your subscription dashboard and choose “Manage billing in Stripe” to update your payment method and pay the outstanding invoice.`
    : `We received your ${amount} payment. Your ArtHub ${plan} subscription is active again and your plan benefits have been restored. No further action is needed.`;
  return {
    subject: failed ? "ArtHub payment failed" : "ArtHub subscription restored",
    text: text + "\n\n" + dashboard,
  };
}

export async function deliverBillingEmails(
  pool: Pool,
  base: string,
  send: (message: Message) => Promise<unknown>,
) {
  for (let i = 0; i < 20; i++) {
    // Lease one job without holding a database connection during SMTP.
    const {
      rows: [job],
    } = await pool.query<Job>(`
      WITH claimed AS (
        UPDATE billing_emails SET attempts=attempts+1, next_attempt=now()+interval '10 minutes'
        WHERE (invoice,kind) IN (
          SELECT invoice,kind FROM billing_emails WHERE next_attempt<=now()
          ORDER BY next_attempt LIMIT 1 FOR UPDATE SKIP LOCKED
        ) RETURNING *
      )
      SELECT c.*, COALESCE(c.plan_name,s.plan) AS plan, u.email, h.amount, h.id AS purchase, h.label, h.pack_size FROM claimed c
      LEFT JOIN subscriptions s ON s.provider_id=c.provider_id
        AND ((c.kind='canceled' AND s.status='canceled') OR
             (c.kind='cancel_scheduled' AND s.cancel_pending AND s.status<>'canceled') OR
             (s.period_start=c.period_start AND
              ((c.kind='failed' AND s.status IN ('past_due','unpaid')) OR
               (c.kind='recovered' AND s.status='active'))))
      LEFT JOIN artwork_refunds r ON c.kind='refunded'
        AND r.stripe_id=c.invoice AND r.status='succeeded'
      LEFT JOIN payment_transactions t ON c.kind IN ('purchase','sale','pack','upgraded','renewed')
        AND t.payment_id=c.invoice
      LEFT JOIN purchases p ON p.id=COALESCE(r.purchase,t.purchase)
      LEFT JOIN checkout_holds h ON h.id=CASE WHEN c.kind='pack' THEN t.pack_order ELSE p.id END AND
        h.status=CASE WHEN c.kind='refunded' THEN 'refunded' ELSE 'paid' END
      LEFT JOIN users u ON u.email_verified AND u.id=CASE
        WHEN c.kind IN ('upgraded','renewed') THEN t.buyer
        WHEN c.kind='sale' AND h.id IS NOT NULL THEN p.artist
        ELSE COALESCE(s.buyer,h.buyer) END`);
    if (!job) return;
    const key = [job.invoice, job.kind, job.attempts];
    // Drop obsolete reminders if the customer already recovered or canceled.
    if (job.email) {
      try {
        await send({ to: job.email, ...content(job, base) });
      } catch {
        console.warn("Billing email delivery deferred");
        await pool.query(
          `UPDATE billing_emails SET next_attempt=now()+$4*interval '1 minute'
           WHERE invoice=$1 AND kind=$2 AND attempts=$3`,
          [...key, Math.min(60, 2 ** (job.attempts - 1))],
        );
        continue;
      }
    }
    await pool.query(
      `UPDATE billing_emails SET next_attempt=NULL, sent_at=CASE WHEN $4 THEN now() END
       WHERE invoice=$1 AND kind=$2 AND attempts=$3`,
      [...key, !!job.email],
    );
  }
}
