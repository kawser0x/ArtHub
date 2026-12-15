import { z } from "zod";
import type { RequestHandler } from "express";
import { fail } from "./errors.js";
import { signupRole } from "../auth/roles.js";

export const requireJson: RequestHandler = (req, res, next) => {
  if (req.is("application/json") === false)
    return fail(res, "UNSUPPORTED_MEDIA_TYPE");
  next();
};
export const resourceId = z.string().uuid();
const email = z.string().trim().toLowerCase().max(254).email();
const password = z
  .string()
  .min(8)
  .max(128)
  .regex(/[A-Z]/)
  .regex(/[a-z]/)
  .regex(/[^a-zA-Z0-9\s]/);
const label = z.string().trim().min(1).max(120);
export const listing = z.object({
  title: label,
  category: label,
  description: z.string().max(5000),
  imageUrl: z.string().url().startsWith("https://").max(2048),
  priceCents: z.number().int().positive().max(2147483647),
  stock: z.number().int().min(0).max(1000000),
});

export const registration = z.object({ email, role: signupRole.optional() });
export const verification = z.object({
  code: z.string().regex(/^[a-f0-9]{48}$/),
  name: label,
  password,
  role: signupRole.default("buyer"),
});
export const login = z.object({ email, password: z.string().max(128) });
export const catalog = z.object({
  q: z.string().max(120).default(""),
  category: label.optional(),
  offset: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().nonnegative())
    .optional()
    .default(0),
});
