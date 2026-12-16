import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { jwt } from "better-auth/plugins";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { PrismaClient } from "../generated/prisma/client.js";
import type { Request } from "express";
import { signupRole } from "./roles.js";
import { linkLifetimeSeconds, verificationLinks } from "./verification.js";

export function createIdentity(
  prisma: PrismaClient,
  config: {
    baseURL: string;
    secret: string;
    sendLink: (email: string, url: string) => Promise<void>;
  },
) {
  const links = verificationLinks(prisma, config.sendLink);
  const auth = betterAuth({
    appName: "ArtHub",
    baseURL: config.baseURL,
    secret: config.secret,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    advanced: { database: { generateId: "uuid" } },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "buyer",
          validator: { input: signupRole },
        },
      },
    },
    emailAndPassword: { enabled: true, requireEmailVerification: true },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: linkLifetimeSeconds,
      sendVerificationEmail: ({ user, token, url }) =>
        links.deliver(user, token, url),
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    plugins: [
      jwt({
        disableSettingJwtHeader: true,
        jwt: {
          expirationTime: "15m",
          definePayload: ({ session }) => ({ sid: session.id }),
        },
      }),
    ],
  });
  const origin = new URL(config.baseURL).origin;
  async function resolve(req: Request) {
    if (req.headers.authorization !== undefined) {
      const token = req.headers.authorization.match(/^Bearer (\S+)$/)?.[1];
      if (!token) return null;
      const { payload } = await auth.api.verifyJWT({ body: { token } });
      if (
        !payload ||
        typeof payload.sid !== "string" ||
        typeof payload.exp !== "number"
      )
        return null;
      // A signed JWT is usable only while its issuing session is still active.
      const active = await prisma.session.findFirst({
        where: {
          id: payload.sid,
          userId: payload.sub,
          expiresAt: { gt: new Date() },
        },
        select: { userId: true },
      });
      return active?.userId ?? null;
    }
    if (!req.headers.cookie) return null;
    if (!["GET", "HEAD"].includes(req.method) && req.headers.origin !== origin)
      return null;
    const current = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    return current?.user.id ?? null;
  }
  return { handler: toNodeHandler(auth), resolve, consumeLink: links.consume };
}
export type Identity = ReturnType<typeof createIdentity>;
