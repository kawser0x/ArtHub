import type { Pool, PoolClient } from "pg";
export const prices = { pro: 999, premium: 1999 };
export const packPrices = { 10: 5000, 20: 8000, 30: 10000 };
export type PackSize = keyof typeof packPrices;
export type Plan = keyof typeof prices;
export type Hold = {
  id: string;
  buyer: string;
  artwork: string | null;
  pack_size: PackSize | null;
  plan: Plan | null;
  amount: number;
  label: string;
  expires_at: Date;
  session_id: string | null;
  status: string;
  url: string | null;
};
export async function atomic<T>(
  pool: Pool,
  fn: (db: PoolClient) => Promise<T>,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
// Clamp short months without losing the original anniversary day.
export function freeCycle(anchor: Date, now: Date) {
  function boundary(delta: number) {
    const d = new Date(anchor);
    d.setUTCFullYear(now.getUTCFullYear(), now.getUTCMonth() + delta + 1, 0);
    d.setUTCDate(Math.min(anchor.getUTCDate(), d.getUTCDate()));
    return d;
  }
  const offset = boundary(0) > now ? -1 : 0;
  return [boundary(offset), boundary(offset + 1)];
}
export async function allowance(db: PoolClient, buyer: string) {
  await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [buyer]);
  const {
    rows: [u],
  } = await db.query(
    "SELECT created_at,clock_timestamp() AS today FROM users WHERE id=$1",
    [buyer],
  );
  const {
    rows: [sub],
  } = await db.query("SELECT * FROM subscriptions WHERE buyer=$1", [buyer]);
  const active =
    sub?.status === "active" &&
    sub.period_start <= u.today &&
    sub.period_end > u.today;
  const plan = active ? sub.plan : "free";
  const [start, end] = active
    ? [sub.period_start, sub.period_end]
    : freeCycle(u.created_at, u.today);
  const {
    rows: [counts],
  } = await db.query(
    `SELECT (SELECT count(*)::int FROM purchases p JOIN checkout_holds h ON h.id=p.id AND h.status='paid' WHERE p.buyer=$1 AND reserved_at >= $2 AND reserved_at < $3) AS used,
 (SELECT count(*)::int FROM checkout_holds WHERE buyer=$1 AND artwork IS NOT NULL AND status='pending' AND created_at >= $2 AND created_at < $3) AS held`,
    [buyer, start, end],
  );
  const limit = plan === "premium" ? null : plan === "pro" ? 9 : 3;
  const managed =
    !!sub && !["canceled", "incomplete_expired"].includes(sub.status);
  return {
    asOf: u.today,
    plan,
    start,
    end,
    limit,
    ...counts,
    remaining:
      limit === null ? null : Math.max(0, limit - counts.used - counts.held),
    billingStatus: sub?.status ?? "none",
    cancelPending: managed && sub.cancel_pending,
    managed,
  };
}
export function reserve(
  pool: Pool,
  buyer: string,
  key: string,
  target: { artworkId: string } | { plan: Plan } | { pack: PackSize },
) {
  return atomic(pool, async (db) => {
    await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [buyer]);
    const {
      rows: [old],
    } = await db.query<Hold>(
      "SELECT * FROM checkout_holds WHERE buyer=$1 AND request_key=$2",
      [buyer, key],
    );
    const art = "artworkId" in target ? target.artworkId : null;
    const plan = "plan" in target ? target.plan : null;
    const pack = "pack" in target ? target.pack : null;
    if (old)
      return old.artwork === art && old.plan === plan && old.pack_size === pack
        ? old
        : null;
    if (pack) {
      const result = await db.query<Hold>(
        "INSERT INTO checkout_holds(buyer,request_key,pack_size,amount,label) VALUES($1,$2,$3,$4,$5) RETURNING *",
        [
          buyer,
          key,
          pack,
          packPrices[pack],
          "ArtHub · " + pack + " artwork publications",
        ],
      );
      return result.rows[0];
    }
    const quota = await allowance(db, buyer);
    let amount: number, label: string;
    if (plan) {
      if (
        quota.managed ||
        (
          await db.query(
            "SELECT 1 FROM checkout_holds WHERE buyer=$1 AND plan IS NOT NULL AND status='pending'",
            [buyer],
          )
        ).rowCount
      )
        return null;
      amount = prices[plan];
      label = plan;
    } else {
      if (quota.remaining === 0) return null;
      const {
        rows: [row],
      } = await db.query(
        "UPDATE artworks SET held=held+1 WHERE id=$1 AND artist<>$2 AND removed_at IS NULL AND stock>held AND NOT sold_original RETURNING price_cents,title",
        [art, buyer],
      );
      if (!row) return null;
      amount = row.price_cents;
      label = row.title;
    }
    const {
      rows: [hold],
    } = await db.query<Hold>(
      "INSERT INTO checkout_holds(buyer,request_key,artwork,plan,amount,label,created_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
      [buyer, key, art, plan, amount, label, quota.asOf],
    );
    return hold;
  });
}
