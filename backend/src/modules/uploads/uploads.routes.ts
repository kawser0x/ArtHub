import type { Router, RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import sharp from "sharp";
import type { Authorize, Query } from "../../routes.js";
import type { ImageHost } from "../../integrations/imgbb.js";
import { fail } from "../../middleware/errors.js";

const maxBytes = 5 * 1024 * 1024;
const multipart = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fields: 1,
    fieldNameSize: 32,
    fieldSize: 32,
    fileSize: maxBytes + 1,
    parts: 3,
  },
}).single("image");
const parse: RequestHandler = (req, res, next) => {
  if (!req.is("multipart/form-data")) return fail(res, "MULTIPART_REQUIRED");
  multipart(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") return fail(res, "IMAGE_TOO_LARGE");
    if (error) return fail(res, "INVALID_INPUT");
    next();
  });
};

async function decode(file: Express.Multer.File) {
  const bytes = file.buffer;
  // Only send supported raster formats to the decoder.
  const format = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    ? "jpeg"
    : bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
      ? "png"
      : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP"
        ? "webp"
        : null;
  if (!format || file.mimetype !== "image/" + format) return null;
  // Some PNG decoders report only the first frame of an animated PNG.
  if (format === "png") {
    for (
      let pos = 8;
      pos + 12 <= bytes.length;
      pos += 12 + bytes.readUInt32BE(pos)
    ) {
      const chunk = bytes.toString("ascii", pos + 4, pos + 8);
      if (chunk === "acTL") return null;
      if (chunk === "IDAT") break;
    }
  }
  const image = sharp(bytes, { limitInputPixels: 24000000, failOn: "warning" });
  const meta = await image.metadata();
  if (meta.format !== format || (meta.pages ?? 1) !== 1) return null;
  // Force a full decode and remove embedded metadata and trailing bytes.
  const clean = await image.rotate().toFormat(format).toBuffer();
  return new Blob([new Uint8Array(clean)], { type: file.mimetype });
}

export function uploadRoutes(
  app: Router,
  query: Query,
  authorize: Authorize,
  host?: ImageHost,
) {
  app.post(
    "/uploads",
    authorize(),
    rateLimit({
      windowMs: 60000,
      limit: 15,
      keyGenerator: (_, res) => res.locals.user.id,
      handler: (_, res) => fail(res, "RATE_LIMITED"),
    }),
    parse,
    async (req, res) => {
      const { id, role } = res.locals.user;
      const purpose = req.body?.purpose;
      if (!req.file || (purpose !== "avatar" && purpose !== "artwork"))
        return fail(res, "INVALID_INPUT");
      if (purpose === "artwork" && role !== "artist")
        return fail(res, "FORBIDDEN");
      if (req.file.size > maxBytes) return fail(res, "IMAGE_TOO_LARGE");
      const image = await decode(req.file).catch(() => null);
      if (!image) return fail(res, "INVALID_IMAGE");
      if (image.size > maxBytes) return fail(res, "IMAGE_TOO_LARGE");
      if (!host) return fail(res, "UPLOAD_UNAVAILABLE");
      let url: string;
      try {
        url = await host(image);
      } catch {
        return fail(res, "UPLOAD_FAILED");
      }
      const { rows } = await query(
        'INSERT INTO uploads(owner_id,purpose,url) VALUES($1,$2,$3) RETURNING id AS "uploadId",purpose,url',
        [id, purpose, url],
      );
      res.status(201).json(rows[0]);
    },
  );
}
