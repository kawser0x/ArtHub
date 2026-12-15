import { z } from "zod";
import type { PrismaClient } from "../generated/prisma/client.js";

export async function provisionFirstAdmin(
  prisma: PrismaClient,
  address: string,
) {
  const email = z.string().trim().toLowerCase().email().parse(address);
  return prisma.$transaction(async (tx) => {
    // Serialize the initial check and promotion even across concurrent CLI runs.
    await tx.$executeRaw`LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`;
    if (
      await tx.user.findFirst({
        where: { role: "admin" },
        select: { id: true },
      })
    ) {
      throw new Error(
        "An admin already exists. Use the authenticated role endpoint.",
      );
    }
    const account = await tx.user.findUnique({
      where: { email },
      select: { id: true, emailVerified: true },
    });
    if (!account?.emailVerified)
      throw new Error("A verified account is required.");
    return tx.user.update({
      where: { id: account.id },
      data: { role: "admin" },
      select: { id: true },
    });
  });
}
