import type { Router, RequestHandler } from "express";
import { z } from "zod";
import type { Authorize } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import { requireJson, resourceId } from "../../middleware/validate.js";
import { allowance, atomic, reserve, type Hold } from "./ledger.js";
import type { Payments } from "./stripe.js";
import { requestRefund } from "./refunds.js";

export function webhook(service: Payments): RequestHandler {
  return async (req, res) => {
    let event;
    try {
      event = service.stripe.webhooks.constructEvent(
        req.body,
        req.get("stripe-signature") ?? "",
        service.secret,
      );
    } catch {
      return fail(res, "INVALID_INPUT");
    }
    await service.process(event);
    res.sendStatus(200);
  };
}
function view(h: Hold) {
  return {
    id: h.id,
    artworkId: h.artwork,
    pack: h.pack_size,
    title: h.label,
    status: h.status,
    amount: h.amount,
    currency: "usd",
    url: h.status === "pending" ? h.url : null,
    expiresAt: h.expires_at,
  };
}
export function paymentRoutes(
  app: Router,
  auth: Authorize,
  service?: Payments,
  pool = service?.pool,
) {
  const ready: RequestHandler = (_, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!service) return fail(res, "BILLING_UNAVAILABLE");
    next();
  };
  const buyer = auth("buyer");
  const artist = auth("artist");
  app.post(
    "/publishing-packs/checkout",
    artist,
    ready,
    requireJson,
    async (req, res) => {
      const key = z
        .string()
        .regex(/^[\w-]{8,128}$/)
        .parse(req.get("Idempotency-Key"));
      const target = z
        .strictObject({
          pack: z.union([z.literal(10), z.literal(20), z.literal(30)]),
        })
        .parse(req.body);
      const hold = await reserve(
        service!.pool,
        res.locals.user.id,
        key,
        target,
      );
      if (!hold) return fail(res, "CHECKOUT_CONFLICT");
      try {
        res.json(view(await service!.start(hold)));
      } catch {
        fail(res, "BILLING_UNAVAILABLE");
      }
    },
  );
  app.post(
    "/publishing-packs/:id/verify",
    artist,
    ready,
    requireJson,
    async (req, res) => {
      const args = [resourceId.parse(req.params.id), res.locals.user.id];
      const lookup = async () =>
        (
          await service!.pool.query<Hold>(
            "SELECT * FROM checkout_holds WHERE id=$1 AND buyer=$2 AND pack_size IS NOT NULL",
            args,
          )
        ).rows[0];
      const hold = await lookup();
      if (!hold) return fail(res, "NOT_FOUND");
      if (hold.status === "pending" && hold.session_id) {
        try {
          const session = await service!.stripe.checkout.sessions.retrieve(
            hold.session_id,
          );
          if (session.status === "expired" || session.payment_status === "paid")
            await service!.settle(
              session,
              "sync:" + session.id + ":" + session.status,
            );
        } catch {
          return fail(res, "BILLING_UNAVAILABLE");
        }
      }
      res.json(view(await lookup()));
    },
  );
  app.post(
    "/admin/purchases/:id/refund",
    auth("admin"),
    ready,
    requireJson,
    async (req, res) => {
      const id = resourceId.parse(req.params.id);
      z.strictObject({}).parse(req.body);
      const status = await requestRefund(service!, id, res.locals.user.id);
      if (!status) return fail(res, "NOT_FOUND");
      res.status(status === "pending" ? 202 : 200).json({ status });
    },
  );
  app.get("/me/subscription", buyer, async (_, res) => {
    res.set("Cache-Control", "private, no-store");
    if (!pool) return fail(res, "BILLING_UNAVAILABLE");
    res.json(await atomic(pool, (db) => allowance(db, res.locals.user.id)));
  });
  app.post(
    "/subscriptions/portal",
    buyer,
    ready,
    requireJson,
    async (req, res) => {
      z.strictObject({}).parse(req.body);
      const {
        rows: [row],
      } = await service!.pool.query(
        "SELECT customer FROM subscriptions WHERE buyer=$1",
        [res.locals.user.id],
      );
      if (!row) return fail(res, "NOT_FOUND");
      const { url } = await service!.stripe.billingPortal.sessions.create({
        customer: row.customer,
        return_url: service!.base + "/dashboard/subscription",
      });
      res.json({ url });
    },
  );
  for (const subscription of [false, true]) {
    app.post(
      subscription ? "/subscriptions/checkout" : "/checkout",
      buyer,
      ready,
      requireJson,
      async (req, res) => {
        const key = z
          .string()
          .regex(/^[\w-]{8,128}$/)
          .parse(req.get("Idempotency-Key"));
        const target = subscription
          ? z.strictObject({ plan: z.enum(["pro", "premium"]) }).parse(req.body)
          : z.strictObject({ artworkId: resourceId }).parse(req.body);
        const h = await reserve(service!.pool, res.locals.user.id, key, target);
        if (!h) return fail(res, "CHECKOUT_CONFLICT");
        try {
          res.json(view(await service!.start(h)));
        } catch {
          fail(res, "BILLING_UNAVAILABLE");
        }
      },
    );
  }
  app.get("/checkout/:id", buyer, ready, async (req, res) => {
    const {
      rows: [h],
    } = await service!.pool.query<Hold>(
      "SELECT * FROM checkout_holds WHERE id=$1 AND buyer=$2 AND pack_size IS NULL",
      [resourceId.parse(req.params.id), res.locals.user.id],
    );
    if (!h) return fail(res, "NOT_FOUND");
    res.json(view(h));
  });
}
