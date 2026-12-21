import { createHash, createHmac, randomInt } from "node:crypto";
import { APIError } from "better-auth/api";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.js";
import { fail } from "../middleware/errors.js";

export const linkLifetimeSeconds = 15 * 60;
export function verificationMessage(
  from: string,
  to: string,
  url: string,
  code: string,
) {
  return {
    from,
    to,
    subject: "Verify your ArtHub email",
    text: `Your ArtHub verification code is ${code}.\n\nEnter this code on ArtHub or open the link below within ${linkLifetimeSeconds / 60} minutes. Using either one invalidates both. Never share this code. If you did not register, ignore this message.\n\n${url}`,
  };
}
const cooldownMs = 60_000;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function verificationLinks(
  prisma: PrismaClient,
  sendLink: (email: string, url: string, code: string) => Promise<void>,
  secret: string,
) {
  const codeDigest = (link: string, code: string) =>
    createHmac("sha256", secret)
      .update("verify-email:" + link + ":" + code)
      .digest("hex");
  const clear = {
    verificationDigest: null,
    verificationCodeDigest: null,
    verificationAttempts: 0,
    verificationExpiresAt: null,
  };
  async function deliver(
    user: { id: string; email: string },
    token: string,
    url: string,
  ) {
    const verificationDigest = digest(token);
    const code = randomInt(1000000).toString().padStart(6, "0");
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
      data: {
        verificationDigest,
        verificationCodeDigest: codeDigest(verificationDigest, code),
        verificationAttempts: 0,
        verificationExpiresAt: new Date(expires),
      },
    });
    // Keep the same response for unknown addresses and suppressed sends.
    if (!reserved.count) return;
    try {
      await sendLink(user.email, url, code);
    } catch {
      // A delayed failure must never invalidate a newer delivery.
      await prisma.user.updateMany({
        where: { id: user.id, verificationDigest },
        data: clear,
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
      data: clear,
    });
    if (!result.count) return fail(res, "INVALID_LINK");
    // Better Auth validates the signed token and changes the account state.
    next();
  };
  const consumeCode: RequestHandler = async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { email, code } = req.body ?? {};
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    )
      return fail(res, "INVALID_CODE");
    const address = email.trim().toLowerCase();
    const pending = await prisma.user.findUnique({
      where: { email: address },
      select: { verificationDigest: true },
    });
    const link = pending?.verificationDigest;
    if (!link) return fail(res, "INVALID_CODE");
    const where = {
      email: address,
      emailVerified: false,
      verificationDigest: link,
      verificationExpiresAt: { gt: new Date() },
      verificationAttempts: { lt: 5 },
    };
    // The same conditional write invalidates both methods, even on simultaneous submissions.
    const verified = await prisma.user.updateMany({
      where: { ...where, verificationCodeDigest: codeDigest(link, code) },
      data: { ...clear, emailVerified: true },
    });
    if (!verified.count) {
      await prisma.user.updateMany({
        where,
        data: { verificationAttempts: { increment: 1 } },
      });
      return fail(res, "INVALID_CODE");
    }
    res.json({ status: true });
  };
  return { deliver, consume, consumeCode };
}
