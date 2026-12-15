import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";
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
const email = z.string().trim().toLowerCase().max(254).email();
const password = z
  .string()
  .min(8)
  .max(128)
  .regex(/[A-Z]/)
  .regex(/[a-z]/)
  .regex(/[^a-zA-Z0-9\s]/);
const label = z.string().trim().min(1).max(120);
const listing = z.object({
  title: label,
  category: label,
  description: z.string().max(5000),
  imageUrl: z.string().url().startsWith("https://").max(2048),
  priceCents: z.number().int().positive().max(2147483647),
  stock: z.number().int().min(0).max(1000000),
});
type Query = (
  sql: string,
  args?: unknown[],
) => Promise<{ rows: Record<string, unknown>[] }>;
export function createApp(
  query: Query,
  send: (to: string, code: string) => Promise<void>,
  secret: string,
  checkDatabase = async () => {
    await query("SELECT 1");
  },
) {
  const host = express();
  const app = express.Router();
  host.use("/api", app);
  app.get("/health", async (_, res) => {
    await checkDatabase();
    res.json({ status: "ok" });
  });
  app.use(express.json({ limit: "32kb" }));
  app.use("/auth", rateLimit({ windowMs: 900000, limit: 30 }));
  app.post(
    ["/auth/register", "/auth/resend"],
    rateLimit({ windowMs: 900000, limit: 5 }),
    async (req, res) => {
      const address = email.parse(req.body?.email);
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
          res.status(503).json({ error: "Mail unavailable. Please retry." });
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
    const data = z
      .object({
        code: z.string().regex(/^[a-f0-9]{48}$/),
        name: label,
        password,
        role: z.enum(["buyer", "artist"]).default("buyer"),
      })
      .parse(req.body);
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
      res.status(400).json({ error: "Invalid or expired code" });
      return;
    }
    res.status(201).json(rows[0]);
  });
  app.post("/auth/login", async (req, res) => {
    const data = z
      .object({ email, password: z.string().max(128) })
      .parse(req.body);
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
      res
        .status(401)
        .json({ error: "Invalid credentials or unverified email" });
      return;
    }
    res.json({
      token: jwt.sign({}, secret, {
        subject: String(user.id),
        expiresIn: "1h",
      }),
    });
  });
  const authorize =
    (...roles: string[]): RequestHandler =>
    async (req, res, next) => {
      let id;
      try {
        id = jwt.verify(
          req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] ?? "",
          secret,
          { algorithms: ["HS256"] },
        ).sub;
      } catch {
        res.sendStatus(401);
        return;
      }
      const {
        rows: [user],
      } = await query(
        "SELECT id,email,name,role FROM users WHERE id=$1 AND verified_at IS NOT NULL",
        [id],
      );
      if (!user) {
        res.sendStatus(401);
        return;
      }
      if (roles.length && !roles.includes(String(user.role))) {
        res.sendStatus(403);
        return;
      }
      res.locals.user = user;
      next();
    };
  app.get("/me", authorize(), (_, res) => {
    res.json(res.locals.user);
  });
  app.get("/artworks", async (req, res) => {
    const { q, category, offset } = z
      .object({
        q: z.string().max(120).default(""),
        category: label.optional(),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query);
    res.json(
      (
        await query(
          `SELECT a.*,u.name AS artist_name FROM artworks a JOIN users u ON a.artist=u.id
WHERE title ILIKE '%'||$1||'%' AND ($2::text IS NULL OR category=$2) ORDER BY created_at DESC,a.id LIMIT 40 OFFSET $3`,
          [q, category ?? null, offset],
        )
      ).rows,
    );
  });
  app.get("/artworks/:id", async (req, res) => {
    const { rows } = await query("SELECT * FROM artworks WHERE id=$1", [
      z.string().uuid().parse(req.params.id),
    ]);
    if (rows.length) res.json(rows[0]);
    else res.sendStatus(404);
  });
  const values = (body: unknown) => {
    const a = listing.parse(body);
    return [
      a.title,
      a.category,
      a.description,
      a.imageUrl,
      a.priceCents,
      a.stock,
    ];
  };
  app.post("/artworks", authorize("artist"), async (req, res) => {
    res
      .status(201)
      .json(
        (
          await query(
            "INSERT INTO artworks(title,category,description,image_url,price_cents,stock,artist) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
            [...values(req.body), res.locals.user.id],
          )
        ).rows[0],
      );
  });
  app.put("/artworks/:id", authorize("artist"), async (req, res) => {
    const { rows } = await query(
      "UPDATE artworks SET title=$1,category=$2,description=$3,image_url=$4,price_cents=$5,stock=$6 WHERE artist=$7 AND id=$8 RETURNING *",
      [
        ...values(req.body),
        res.locals.user.id,
        z.string().uuid().parse(req.params.id),
      ],
    );
    if (rows.length) res.json(rows[0]);
    else res.sendStatus(404);
  });
  app.delete(
    "/artworks/:id",
    authorize("artist", "admin"),
    async (req, res) => {
      const { id, role } = res.locals.user;
      const { rows } = await query(
        "DELETE FROM artworks WHERE id=$1 AND (artist=$2 OR $3::boolean) RETURNING id",
        [z.string().uuid().parse(req.params.id), id, role === "admin"],
      );
      res.sendStatus(rows.length ? 204 : 404);
    },
  );
  app.use("/favorites", authorize("buyer"));
  app.get("/favorites", async (_, res) => {
    res.json(
      (
        await query(
          "SELECT a.* FROM artworks a JOIN favorites f ON f.artwork=a.id WHERE buyer=$1",
          [res.locals.user.id],
        )
      ).rows,
    );
  });
  app.put("/favorites/:id", async (req, res) => {
    await query("INSERT INTO favorites VALUES($1,$2) ON CONFLICT DO NOTHING", [
      res.locals.user.id,
      z.string().uuid().parse(req.params.id),
    ]);
    res.sendStatus(204);
  });
  app.delete("/favorites/:id", async (req, res) => {
    await query("DELETE FROM favorites WHERE buyer=$1 AND artwork=$2", [
      res.locals.user.id,
      z.string().uuid().parse(req.params.id),
    ]);
    res.sendStatus(204);
  });
  app.patch("/users/:id/role", authorize("admin"), async (req, res) => {
    const { rows } = await query(
      "UPDATE users SET role=$1 WHERE id=$2 AND verified_at IS NOT NULL AND id<>$3 RETURNING id,role",
      [
        z.enum(["buyer", "artist", "admin"]).parse(req.body?.role),
        z.string().uuid().parse(req.params.id),
        res.locals.user.id,
      ],
    );
    if (rows.length) res.json(rows[0]);
    else res.sendStatus(404);
  });
  const errors: ErrorRequestHandler = (err, _, res, _next) => {
    if (err instanceof z.ZodError || err.status === 400) res.sendStatus(400);
    else if (err.code === "23503") res.sendStatus(404);
    else res.sendStatus(err.status === 413 ? 413 : 500);
  };
  app.use(errors);
  return host;
}
