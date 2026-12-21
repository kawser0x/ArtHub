import { mongo, cleanup, indexComments } from "./modules/comments.js";
import { configured } from "./modules/payments/stripe.js";
import { deliverBillingEmails } from "./modules/payments/email.js";
import { createApp } from "./app.js";
import { imgbb } from "./integrations/imgbb.js";
import { serverEnv } from "./config/env.js";
import { createDatabase } from "./db/prisma.js";
import nodemailer from "nodemailer";
import { createIdentity } from "./auth/better-auth.js";
import { verificationMessage } from "./auth/verification.js";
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
const address = process.env.ARTHUB_GMAIL_ADDRESS?.trim();
const password = process.env.ARTHUB_GMAIL_APP_PASSWORD?.replace(/\s/g, "");
if (!!address !== !!password)
  throw Error("Set both ArtHub Gmail settings or leave both empty.");
const authMail =
  address && password
    ? nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: address, pass: password },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      })
    : mail;
const identity = createIdentity(db.prisma, {
  localInbox:
    !address &&
    ["localhost", "127.0.0.1"].includes(env.SMTP_HOST) &&
    env.SMTP_PORT === 1025,
  baseURL: env.BETTER_AUTH_URL,
  google: env.google,
  secret: env.BETTER_AUTH_SECRET,
  async sendReset(to, code) {
    await authMail.sendMail({
      from: address || env.MAIL_FROM,
      to,
      subject: "Reset your ArtHub password",
      text: `Your ArtHub password reset code is ${code}.\n\nUse it within 15 minutes. Only the latest code works. Never share this code. If you did not request a password reset, ignore this email.`,
    });
  },
  async sendLink(to, url, code) {
    await authMail.sendMail(
      verificationMessage(address || env.MAIL_FROM, to, url, code),
    );
  },
});
const comments = mongo(db.pool, process.env);
let cleaning = false,
  indexed = false;
async function syncComments() {
  if (!comments || cleaning) return;
  cleaning = true;
  try {
    if (!indexed) {
      await indexComments(comments);
      indexed = true;
    }
    await cleanup(comments);
  } catch {
    console.warn("Comment maintenance deferred");
  } finally {
    cleaning = false;
  }
}
const maintenance = setInterval(syncComments, 30000);
maintenance.unref();
void syncComments();
const payments = configured(db.pool, env.BETTER_AUTH_URL, process.env);
let delivering = false;
async function notifyBuyers() {
  if (!payments || delivering) return;
  delivering = true;
  try {
    await deliverBillingEmails(db.pool, env.BETTER_AUTH_URL, (message) =>
      mail.sendMail({ from: env.MAIL_FROM, ...message }),
    );
  } catch {
    console.warn("Billing email queue unavailable");
  } finally {
    delivering = false;
  }
}
const emailTimer = setInterval(notifyBuyers, 5000);
emailTimer.unref();
void notifyBuyers();
let running = false;
async function reconcile() {
  if (!payments || running) return;
  running = true;
  try {
    await payments.reconcile();
  } catch {
    console.warn("Payment sync deferred");
  } finally {
    running = false;
  }
}
const timer = setInterval(reconcile, 60000);
timer.unref();
void reconcile();
const server = createApp(
  (sql, args) => db.pool.query(sql, args),
  db.check,
  identity,
  env.IMGBB_API_KEY ? imgbb(env.IMGBB_API_KEY) : undefined,
  payments,
  comments,
  db.pool,
  env.CONTACT_TO
    ? (message) =>
        mail.sendMail({ from: env.MAIL_FROM, to: env.CONTACT_TO, ...message })
    : undefined,
).listen(env.PORT, () => console.log("ArtHub listening on port", env.PORT));

function shutdown() {
  clearInterval(emailTimer);
  clearInterval(timer);
  clearInterval(maintenance);
  server.close(async () => {
    await comments?.client.close();
    await db.close();
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
