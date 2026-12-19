import type { Router } from "express";
import type { Authorize, Query } from "../routes.js";
export function reports(app: Router, query: Query, auth: Authorize) {
  for (const sales of [true, false]) {
    app.get(
      sales ? "/me/sales" : "/me/purchases",
      auth(sales ? "artist" : "buyer"),
      async (_, res) => {
        const { rows } = await query(
          `SELECT p.id,p.artwork,p.purchased_at,p.image_url,h.label AS title,h.status,
 t.amount,t.currency,u.name AS counterpart,a.removed_at IS NULL AS visible
 FROM purchases p JOIN payment_transactions t ON t.purchase=p.id
 JOIN checkout_holds h ON h.id=p.id AND h.status IN ('paid','refunded')
 JOIN artworks a ON a.id=p.artwork JOIN users u ON u.id=${sales ? "p.buyer" : "p.artist"}
 WHERE ${sales ? "p.artist" : "p.buyer"}=$1 ORDER BY p.purchased_at DESC,p.id`,
          [res.locals.user.id],
        );
        res.set("Cache-Control", "private, no-store").json({
          items: rows,
          totalCents: rows.reduce(
            (sum, row) =>
              sum + (row.status === "paid" ? Number(row.amount) : 0),
            0,
          ),
        });
      },
    );
  }
}
