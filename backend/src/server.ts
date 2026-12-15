import { createApp } from "./app.js";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { z } from "zod";
const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().default(587),
    SMTP_USER: z.string().min(1),
    SMTP_PASS: z.string().min(1),
    MAIL_FROM: z.string().email(),
    PORT: z.coerce.number().default(4000),
  })
  .parse(process.env);
const db = new Pool({ connectionString: env.DATABASE_URL });
await db.query(readFileSync("schema.sql", "utf8"));
const mail = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  requireTLS: true,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});
createApp(
  (sql, args) => db.query(sql, args),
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
).listen(env.PORT, () => console.log("ArtHub listening on port", env.PORT));
