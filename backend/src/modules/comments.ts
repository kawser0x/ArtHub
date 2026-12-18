import { MongoClient, type Collection } from "mongodb";
import { randomUUID } from "node:crypto";
import type { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { atomic } from "./payments/ledger.js";
import type { Authorize, Dependencies, Query } from "../routes.js";
import { resourceId, requireJson } from "../middleware/validate.js";
import { fail } from "../middleware/errors.js";
type Entry = {
  _id: string;
  artworkId: string;
  userId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
};
export type Comments = { pool: Pool; collection: Collection<Entry> };
export function mongo(pool: Pool, env: NodeJS.ProcessEnv) {
  const uri = env.MONGODB_URI,
    name = env.MONGODB_DB;
  if (!uri && !name) return;
  if (!uri || !name) throw Error("Set MONGODB_URI and MONGODB_DB together");
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 3000,
    socketTimeoutMS: 5000,
  });
  return {
    pool,
    client,
    collection: client.db(name).collection<Entry>("comments"),
  };
}
export function indexComments(store: Comments) {
  return store.collection.createIndex({ artworkId: 1, createdAt: -1, _id: -1 });
}
export async function cleanup(store: Comments) {
  const { rows } = await store.pool.query(
    "SELECT artwork FROM comment_cleanup ORDER BY queued_at LIMIT 100",
  );
  for (const { artwork } of rows) {
    await store.collection.deleteMany({ artworkId: artwork });
    await store.pool.query("DELETE FROM comment_cleanup WHERE artwork=$1", [
      artwork,
    ]);
  }
}
const input = z.strictObject({ body: z.string().trim().min(1).max(2000) });
const accessSql = `SELECT EXISTS (SELECT 1 FROM purchases p JOIN payment_transactions t ON t.purchase=p.id JOIN checkout_holds h ON h.id=p.id AND h.status='paid' WHERE p.artwork=a.id AND p.buyer=$2) AS purchased FROM artworks a WHERE a.id=$1 AND a.removed_at IS NULL`;
async function visible(query: Query, id: string) {
  return (
    (
      await query("SELECT 1 FROM artworks WHERE id=$1 AND removed_at IS NULL", [
        id,
      ])
    ).rows.length > 0
  );
}
export function commentRoutes(
  app: Router,
  deps: Dependencies,
  authorize: Authorize,
) {
  const store = deps.comments;
  app.get("/artworks/:id/comments", async (req, res) => {
    const id = resourceId.parse(req.params.id);
    const viewer = await deps.identity?.resolve(req);
    const {
      rows: [access],
    } = await deps.query(accessSql, [id, viewer ?? null]);
    if (!access) return fail(res, "NOT_FOUND");
    if (!store) return fail(res, "COMMENTS_UNAVAILABLE");
    const { offset } = z
      .object({
        offset: z.coerce.number().int().min(0).max(2147483647).default(0),
      })
      .parse(req.query);
    const entries = await store.collection
      .find({ artworkId: id })
      .sort({ createdAt: -1, _id: -1 })
      .skip(offset)
      .limit(21)
      .toArray();
    const authors = await deps.query(
      "SELECT id,name FROM users WHERE id=ANY($1::uuid[])",
      [entries.map((e) => e.userId)],
    );
    const names = new Map(authors.rows.map((u) => [u.id, u.name]));
    res.set("Cache-Control", "private, no-store").json({
      purchased: access.purchased,
      more: entries.length > 20,
      items: entries.slice(0, 20).map((e) => ({
        id: e._id,
        author: names.get(e.userId) ?? "Buyer",
        mine: e.userId === viewer,
        body: e.body,
        createdAt: e.createdAt,
      })),
    });
  });
  app.post(
    "/artworks/:id/comments",
    authorize("buyer"),
    requireJson,
    async (req, res) => {
      const artworkId = resourceId.parse(req.params.id),
        userId = res.locals.user.id;
      const { body } = input.parse(req.body);
      if (!store) return fail(res, "COMMENTS_UNAVAILABLE");
      // Hold a shared row lock through insertion so cleanup cannot finish before the write.
      const result = await atomic(store.pool, async (db) => {
        const {
          rows: [row],
        } = await db.query(accessSql + " FOR SHARE OF a", [artworkId, userId]);
        if (!row) return "NOT_FOUND" as const;
        if (!row.purchased) return "FORBIDDEN" as const;
        const now = new Date();
        await store.collection.insertOne({
          _id: randomUUID(),
          artworkId,
          userId,
          body,
          createdAt: now,
          updatedAt: now,
        });
      });
      if (result) return fail(res, result);
      res.sendStatus(201);
    },
  );
  for (const method of ["patch", "delete"] as const) {
    app[method](
      "/comments/:id",
      authorize("buyer"),
      ...(method === "patch" ? [requireJson] : []),
      async (req, res) => {
        if (!store) return fail(res, "COMMENTS_UNAVAILABLE");
        const match = {
          _id: resourceId.parse(req.params.id),
          userId: res.locals.user.id,
        };
        const comment = await store.collection.findOne(match);
        if (!comment || !(await visible(deps.query, comment.artworkId)))
          return fail(res, "NOT_FOUND");
        const changed =
          method === "patch"
            ? (
                await store.collection.updateOne(match, {
                  $set: {
                    body: input.parse(req.body).body,
                    updatedAt: new Date(),
                  },
                })
              ).matchedCount
            : (await store.collection.deleteOne(match)).deletedCount;
        if (!changed) return fail(res, "NOT_FOUND");
        res.sendStatus(204);
      },
    );
  }
}
