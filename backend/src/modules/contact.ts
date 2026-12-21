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

type ContactMessage = {
  subject: string;
  text: string;
} & (
  { recipient: "admin"; replyTo: string } | { recipient: "user"; to: string }
);
export type ContactSender = (mail: ContactMessage) => Promise<unknown>;

export function contactEnvelope(
  message: ContactMessage,
  from: string,
  admin: string,
) {
  return {
    from,
    to: message.recipient === "admin" ? admin : message.to,
    replyTo: message.recipient === "admin" ? message.replyTo : undefined,
    subject: message.subject,
    text: message.text,
  };
}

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
      const reference = "Reference: " + res.locals.requestId;
      try {
        await send({
          recipient: "admin",
          replyTo: email,
          subject: "ArtHub contact • " + topic,
          text: [
            reference,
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
      // The public form must not forward arbitrary visitor content to a third party.
      try {
        await send({
          recipient: "user",
          to: email,
          subject: "ArtHub received your message",
          text: [
            "Thanks for contacting ArtHub. Our team received your message and will reply to this address.",
            "",
            reference,
            "",
            "If you didn’t contact ArtHub, you can ignore this email.",
          ].join("\n"),
        });
      } catch {
        // The team already has the message. Do not prompt a duplicate submission.
        res.status(200).json({ confirmationSent: false });
        return;
      }
      res.sendStatus(204);
    },
  );
}
