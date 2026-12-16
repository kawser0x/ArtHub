import { createHash } from "node:crypto";
import { APIError } from "better-auth/api";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.js";
import { fail } from "../middleware/errors.js";

export const linkLifetimeSeconds = 15 * 60;
export function verificationMessage(from: string, to: string, url: string) {
  return {
    from,
    to,
    subject: "Verify your ArtHub email",
    text: `Use this link once within ${linkLifetimeSeconds / 60} minutes to verify your ArtHub email. If you did not register, ignore this message.\n\n${url}`,
  };
}
const cooldownMs = 60_000;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function verificationLinks(
  prisma: PrismaClient,
  sendLink: (email: string, url: string) => Promise<void>,
) {
  async function deliver(
    user: { id: string; email: string },
    token: string,
    url: string,
  ) {
    const verificationDigest = digest(token);
    const expires = Date.now() + linkLifetimeSeconds * 1000;
    // Conditional reservation serializes competing resends across API instances.
    const reserved = await prisma.user.updateMany({
      where: {
        id: user.id,
        email: user.email,
        emailVerified: false,
        accounts: { some: { providerId: "credential" } },
        OR: [
          { verificationExpiresAt: null },
          { verificationExpiresAt: { lte: new Date(expires - cooldownMs) } },
        ],
      },
      data: { verificationDigest, verificationExpiresAt: new Date(expires) },
    });
    // Keep the same response for unknown addresses and suppressed sends.
    if (!reserved.count) return;
    try {
      await sendLink(user.email, url);
    } catch {
      // A delayed failure must never invalidate a newer delivery.
      await prisma.user.updateMany({
        where: { id: user.id, verificationDigest },
        data: { verificationDigest: null, verificationExpiresAt: null },
      });
      throw new APIError("SERVICE_UNAVAILABLE", {
        code: "MAIL_UNAVAILABLE",
        message: "Verification mail unavailable. Please retry.",
      });
    }
  }

  const consume: RequestHandler = async (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    const token = req.query.token;
    if (req.method !== "GET" || typeof token !== "string" || !token)
      return fail(res, "INVALID_LINK");
    // A single conditional write permits exactly one concurrent redemption.
    const result = await prisma.user.updateMany({
      where: {
        verificationDigest: digest(token),
        verificationExpiresAt: { gt: new Date() },
        emailVerified: false,
      },
      data: { verificationDigest: null, verificationExpiresAt: null },
    });
    if (!result.count) return fail(res, "INVALID_LINK");
    // Better Auth validates the signed token and changes the account state.
    next();
  };
  return { deliver, consume };
}
