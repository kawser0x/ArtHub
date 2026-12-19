import { z } from "zod";

export function databaseUrl(value: string | undefined) {
  const message =
    "DATABASE_URL must be a PostgreSQL URL with a host and database name";
  if (!value?.trim())
    throw new Error(
      "DATABASE_URL is required. Set it in backend/.env or run npm run dev for the demo.",
    );
  if (!URL.canParse(value)) throw new Error(message);
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  )
    throw new Error(message);
  return value.trim();
}

const port = z.coerce.number().int().min(1).max(65535);
export function googleCredentials(source: NodeJS.ProcessEnv) {
  const clientId = source.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = source.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return undefined;
  if (!clientId || !clientSecret)
    throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET together.");
  return { clientId, clientSecret };
}

export function serverEnv(source: NodeJS.ProcessEnv) {
  const DATABASE_URL = databaseUrl(source.DATABASE_URL);
  const result = z
    .object({
      BETTER_AUTH_SECRET: z.string().trim().min(32),
      BETTER_AUTH_URL: z
        .url({ protocol: /^https?$/ })
        .transform((value) => new URL(value).origin),
      SMTP_HOST: z.string().min(1),
      IMGBB_API_KEY: z.string().trim().optional(),
      SMTP_PORT: port.default(587),
      SMTP_USER: z.string().min(1),
      SMTP_PASS: z.string().min(1),
      MAIL_FROM: z.string().email(),
      CONTACT_TO: z.string().trim().email().optional(),
      PORT: port.default(4000),
    })
    .safeParse(source);
  if (!result.success)
    throw new Error(
      "Invalid backend settings: " +
        result.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  return { DATABASE_URL, ...result.data, google: googleCredentials(source) };
}
