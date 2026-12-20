import type { Query } from "../../routes.js";

const freeLimit = 5;

export async function publications(query: Query, artist: string) {
  // A listing consumes one lifetime slot, even after sale or archival.
  const { rows } = await query(
    `SELECT (SELECT count(*)::int FROM artworks WHERE artist=$1) AS used,
      (SELECT coalesce(sum(pack_size),0)::int FROM checkout_holds
       WHERE buyer=$1 AND status='paid' AND pack_size IS NOT NULL) AS purchased,
      coalesce((SELECT amount FROM publication_overage WHERE artist=$1),0) AS legacy`,
    [artist],
  );
  const used = Number(rows[0].used);
  const { purchased, legacy } = rows[0];
  return {
    used,
    freeLimit,
    purchased: Number(purchased),
    remaining: Math.max(
      0,
      freeLimit + Number(legacy) + Number(purchased) - used,
    ),
  };
}
