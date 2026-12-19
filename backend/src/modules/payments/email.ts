import type { Pool } from "pg";
import { prices, type Plan } from "./ledger.js";

type Message = { to: string; subject: string; text: string };
type Job = {
  invoice: string;
  kind: "failed" | "recovered";
  attempts: number;
  email: string | null;
  plan: Plan;
};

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
      SELECT c.*, s.plan, u.email FROM claimed c
      LEFT JOIN subscriptions s ON s.provider_id=c.provider_id
        AND s.period_start=c.period_start AND
        ((c.kind='failed' AND s.status IN ('past_due','unpaid')) OR
         (c.kind='recovered' AND s.status='active'))
      LEFT JOIN users u ON u.id=s.buyer AND u.email_verified`);
    if (!job) return;
    const key = [job.invoice, job.kind, job.attempts];
    // Drop obsolete reminders if the customer already recovered or canceled.
    if (job.email) {
      const plan = job.plan === "pro" ? "Pro" : "Premium";
      const amount = "$" + (prices[job.plan] / 100).toFixed(2);
      const failed = job.kind === "failed";
      const text = failed
        ? `We couldn't collect your ${amount} monthly payment for ArtHub ${plan}. Free purchase limits apply until payment succeeds.\n\nOpen your subscription dashboard and choose “Manage billing in Stripe” to update your payment method and pay the outstanding invoice.`
        : `We received your ${amount} payment. Your ArtHub ${plan} subscription is active again and your plan benefits have been restored. No further action is needed.`;
      try {
        await send({
          to: job.email,
          subject: failed
            ? "ArtHub payment failed"
            : "ArtHub subscription restored",
          text: text + "\n\n" + new URL("/dashboard/subscription", base).href,
        });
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
