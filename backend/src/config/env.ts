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
export function serverEnv(source: NodeJS.ProcessEnv) {
  const DATABASE_URL = databaseUrl(source.DATABASE_URL);
  const result = z
    .object({
      JWT_SECRET: z.string().min(32),
      BETTER_AUTH_SECRET: z.string().trim().min(32),
      BETTER_AUTH_URL: z
        .url({ protocol: /^https?$/ })
        .transform((value) => new URL(value).origin),
      SMTP_HOST: z.string().min(1),
      SMTP_PORT: port.default(587),
      SMTP_USER: z.string().min(1),
      SMTP_PASS: z.string().min(1),
      MAIL_FROM: z.string().email(),
      PORT: port.default(4000),
    })
    .safeParse(source);
  if (!result.success)
    throw new Error(
      "Invalid backend settings: " +
        result.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  return { DATABASE_URL, ...result.data };
}
