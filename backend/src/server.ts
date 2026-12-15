import { createApp } from "./app.js";
import { serverEnv } from "./config/env.js";
import { createDatabase } from "./db/prisma.js";
import nodemailer from "nodemailer";
import { createIdentity } from "./auth/better-auth.js";
const env = serverEnv(process.env);
const db = createDatabase(env.DATABASE_URL);
await db.check();
const mail = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  requireTLS: true,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});
const identity = createIdentity(db.prisma, {
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  async sendLink(to, url) {
    await mail.sendMail({
      from: env.MAIL_FROM,
      to,
      subject: "Verify your ArtHub email",
      text:
        "Verify your email to sign in to ArtHub. If you did not register, ignore this message.\n\n" +
        url,
    });
  },
});
const server = createApp(
  (sql, args) => db.pool.query(sql, args),
  async (to, code) => {
    await mail.sendMail({
      from: env.MAIL_FROM,
      to,
      subject: "Verify your ArtHub email",
      text:
        "Enter this code in ArtHub within 15 minutes. Never share it. Ignore this email if you did not register.\n\n" +
        code,
    });
  },
  env.JWT_SECRET,
  db.check,
  identity,
).listen(env.PORT, () => console.log("ArtHub listening on port", env.PORT));

function shutdown() {
  server.close(async () => {
    await db.close();
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
