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
    google?: { clientId: string; clientSecret: string };
    sendLink: (email: string, url: string, code: string) => Promise<void>;
    localInbox?: boolean;
    sendReset: (email: string, token: string) => Promise<void>;
  },
) {
  const links = verificationLinks(prisma, config.sendLink, config.secret);
  const origin = new URL(config.baseURL).origin;
  const auth = betterAuth({
    appName: "ArtHub",
    baseURL: config.baseURL,
    trustedOrigins: [origin],
    onAPIError: { errorURL: origin + "/" },
    socialProviders: config.google ? { google: config.google } : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: false },
    },
    secret: config.secret,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    advanced: { database: { generateId: "uuid" } },
    user: {
      validateUserInfo: ({ source, user }) => {
        if (source.method === "oauth" && user.emailVerified !== true) {
          return { error: "unverified_provider_email" };
        }
      },
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "buyer",
          validator: { input: signupRole },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 900,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, token }) {
        const credential = await prisma.account.findFirst({
          where: { userId: user.id, providerId: "credential" },
          select: { id: true },
        });
        if (credential) await config.sendReset(user.email, token);
      },
    },
    emailVerification: {
      sendOnSignUp: false,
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
  return {
    handler: toNodeHandler(async (request: globalThis.Request) => {
      const response = await auth.handler(request);
      if (
        request.method !== "POST" ||
        !new URL(request.url).pathname.endsWith("/sign-up/email") ||
        !response.ok
      )
        return response;
      // Send after commit so delivery failures reach the registration form.
      const { user } = await response.clone().json();
      if (user?.email) {
        try {
          await auth.api.sendVerificationEmail({ body: { email: user.email } });
        } catch {
          return Response.json(
            {
              code: "MAIL_UNAVAILABLE",
              message: "Verification mail unavailable. Please retry.",
            },
            { status: 503 },
          );
        }
      }
      return response;
    }),
    resolve,
    consumeLink: links.consume,
    consumeCode: links.consumeCode,
    localInbox: !!config.localInbox,
    googleEnabled: !!config.google,
  };
}
export type Identity = ReturnType<typeof createIdentity>;
