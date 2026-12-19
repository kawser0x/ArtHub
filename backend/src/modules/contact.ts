import type { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { httpConfig } from "../config/http.js";
import { fail } from "../middleware/errors.js";
import { requireJson } from "../middleware/validate.js";

const contact = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\r\n]+$/),
  email: z.string().trim().max(254).email(),
  topic: z.enum([
    "Artwork",
    "Orders",
    "Account",
    "Billing",
    "Privacy",
    "Feedback",
    "Other",
  ]),
  message: z.string().trim().min(1).max(3000),
});

export type ContactSender = (mail: {
  replyTo: string;
  subject: string;
  text: string;
}) => Promise<unknown>;

export function contactRoute(app: Router, send?: ContactSender) {
  app.post(
    "/contact",
    requireJson,
    rateLimit({
      windowMs: httpConfig.authWindowMs,
      limit: httpConfig.emailLimit,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      handler: (_, res) => fail(res, "RATE_LIMITED"),
    }),
    async (req, res) => {
      const { name, email, topic, message } = contact.parse(req.body);
      if (!send) return fail(res, "CONTACT_UNAVAILABLE");
      try {
        await send({
          replyTo: email,
          subject: "ArtHub contact • " + topic,
          text: [
            `Name: ${name}`,
            `Email: ${email}`,
            `Topic: ${topic}`,
            "",
            message,
          ].join("\n"),
        });
      } catch {
        return fail(res, "CONTACT_UNAVAILABLE");
      }
      res.sendStatus(204);
    },
  );
}
