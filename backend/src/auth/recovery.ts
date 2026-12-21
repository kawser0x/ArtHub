import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "../generated/prisma/client.js";

export const recoveryInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  token: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(128),
});

export function recoveryCodes(prisma: PrismaClient, secret: string) {
  const digest = (email: string, token: string, code: string) =>
    createHmac("sha256", secret)
      .update(JSON.stringify(["reset", email, token, code]))
      .digest("hex");

  async function send(
    id: string,
    email: string,
    token: string,
    deliver: (email: string, code: string) => Promise<void>,
  ) {
    const code = randomInt(1000000).toString().padStart(6, "0");
    // One slot per user, independent of Better Auth's random verification IDs.
    const data = {
      identifier: "recovery:" + token,
      value: digest(email.toLowerCase(), token, code) + ":0",
      expiresAt: new Date(Date.now() + 900_000),
    };
    await prisma.verification.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
    try {
      await deliver(email, code);
    } catch {
      await prisma.verification.deleteMany({
        where: { id, identifier: data.identifier },
      });
      throw new Error("Recovery mail unavailable");
    }
  }

  async function consume(email: string, code: string) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) return;
    // Serialize attempts, including simultaneous submissions and resends.
    return prisma.$transaction(async (tx) => {
      const [slot] = await tx.$queryRaw<
        { identifier: string; value: string; expires_at: Date }[]
      >`
        SELECT identifier, value, expires_at FROM verifications
        WHERE id = ${user.id}::uuid AND identifier LIKE 'recovery:%'
        FOR UPDATE`;
      // Issuance and Better Auth both use the API clock. Check after locking.
      if (!slot || !(slot.expires_at.getTime() > Date.now())) return;
      const token = slot.identifier.slice("recovery:".length);
      const [hash, attempts] = slot.value.split(":");
      const valid = timingSafeEqual(
        Buffer.from(hash),
        Buffer.from(digest(email, token, code)),
      );
      const where = { id: user.id };
      if (valid || Number(attempts) >= 4) {
        await tx.verification.delete({ where });
      } else {
        await tx.verification.update({
          where,
          data: { value: hash + ":" + (Number(attempts) + 1) },
        });
      }
      return valid ? token : undefined;
    });
  }
  return { send, consume };
}
