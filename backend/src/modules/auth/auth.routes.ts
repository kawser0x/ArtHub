import type { Router } from "express";
import type { Dependencies } from "../../routes.js";
import { fail } from "../../middleware/errors.js";
import {
  login,
  registration,
  verification,
  requireJson,
} from "../../middleware/validate.js";
import { httpConfig } from "../../config/http.js";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, maxmem: 256 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );

const limit = (limit: number) =>
  rateLimit({
    windowMs: httpConfig.authWindowMs,
    limit,
    handler: (_, res) => fail(res, "RATE_LIMITED"),
  });
export function authRoutes(app: Router, { query, send, secret }: Dependencies) {
  app.use("/auth", requireJson, limit(httpConfig.authLimit));
  app.post(
    ["/auth/register", "/auth/resend"],
    limit(httpConfig.emailLimit),
    async (req, res) => {
      const address = registration.parse(req.body).email;
      const code = randomBytes(24).toString("hex");
      const { rows } = await query(
        `INSERT INTO users(email,name,role,password_hash,code_hash,expires)
VALUES($1,'','buyer','',$2,now()+interval '15 minutes')
ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,expires=excluded.expires
WHERE users.verified_at IS NULL AND users.expires<now()+interval '14 minutes' RETURNING id`,
        [address, digest(code)],
      );
      if (rows.length) {
        try {
          await send(address, code);
        } catch {
          await query(
            "DELETE FROM users WHERE code_hash=$1 AND verified_at IS NULL",
            [digest(code)],
          );
          fail(res, "MAIL_UNAVAILABLE");
          return;
        }
      }
      res.status(202).json({
        message:
          "Check your inbox if eligible. Allow one minute before requesting another code.",
      });
    },
  );
  app.post("/auth/verify", async (req, res) => {
    const data = verification.parse(req.body);
    const salt = randomBytes(16).toString("hex");
    const hash = await derive(data.password, salt);
    const { rows } = await query(
      `UPDATE users SET verified_at=now(),email_verified=true,code_hash=NULL,expires=NULL,name=$2,role=$3,password_hash=$4
WHERE code_hash=$1 AND expires>now() AND verified_at IS NULL RETURNING id,name,role`,
      [
        digest(data.code),
        data.name,
        data.role,
        salt + ":" + hash.toString("hex"),
      ],
    );
    if (!rows.length) {
      fail(res, "INVALID_CODE");
      return;
    }
    res.status(201).json(rows[0]);
  });
  app.post("/auth/login", async (req, res) => {
    const data = login.parse(req.body);
    const {
      rows: [user],
    } = await query(
      "SELECT id,password_hash FROM users WHERE email=$1 AND verified_at IS NOT NULL AND password_hash IS NOT NULL",
      [data.email],
    );
    const [salt, hash] = (user?.password_hash as string | undefined)?.split(
      ":",
    ) ?? ["dummy", ""];
    const key = await derive(data.password, salt);
    if (!user || !timingSafeEqual(key, Buffer.from(hash, "hex"))) {
      fail(res, "UNAUTHORIZED");
      return;
    }
    res.json({
      token: jwt.sign({}, secret, {
        subject: String(user.id),
        expiresIn: "1h",
      }),
    });
  });
}
