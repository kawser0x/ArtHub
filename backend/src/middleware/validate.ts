import { z } from "zod";
import type { RequestHandler } from "express";
import { fail } from "./errors.js";

export const requireJson: RequestHandler = (req, res, next) => {
  if (req.is("application/json") === false)
    return fail(res, "UNSUPPORTED_MEDIA_TYPE");
  next();
};
export const resourceId = z.string().uuid();
const label = z.string().trim().min(1).max(120);
export const listing = z.object({
  title: label,
  category: label,
  description: z.string().max(5000),
  uploadId: resourceId,
  priceCents: z.number().int().positive().max(2147483647),
  stock: z.number().int().min(0).max(1000000),
});

// New originals start with one available copy unless the artist supplies stock.
export const publication = listing.strict().extend({
  description: listing.shape.description.trim(),
  isPrint: z.boolean().optional(),
  stock: listing.shape.stock.default(1),
});

const integer = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(2147483647));
export const catalog = z
  .object({
    q: z.string().trim().max(120).default(""),
    category: label.optional(),
    artist: resourceId.optional(),
    minPrice: integer.default(0),
    maxPrice: integer.default(2147483647),
    sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    page: integer.pipe(z.number().min(1)).optional(),
    offset: integer.default(0),
  })
  .refine((v) => v.minPrice <= v.maxPrice);
