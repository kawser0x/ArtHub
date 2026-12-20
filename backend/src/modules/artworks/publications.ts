import type { Query } from "../../routes.js";

const freeLimit = 5;

export async function publications(query: Query, artist: string) {
  // A listing consumes one lifetime slot, even after sale or archival.
  const { rows } = await query(
    "SELECT count(*)::int AS used FROM artworks WHERE artist=$1",
    [artist],
  );
  const used = Number(rows[0].used);
  return { used, freeLimit, remaining: Math.max(0, freeLimit - used) };
}
