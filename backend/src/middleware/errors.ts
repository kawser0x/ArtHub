import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { ZodError } from "zod";

const failures = {
  INVALID_CODE: [400, "Invalid or expired verification code. Use the newest email or request another."],
  PUBLICATION_LIMIT: [409, "No publications remaining. Choose a publishing pack in your studio."],
  CONTACT_UNAVAILABLE: [503, "Unable to send your message. Please try again later."],
  COMMENTS_UNAVAILABLE: [503, "Comments are temporarily unavailable."],
  BILLING_UNAVAILABLE: [
    503,
    "Billing is unavailable. Retry with the same key.",
  ],
  CHECKOUT_CONFLICT: [
    409,
    "Check availability, remaining allowance and outstanding checkouts.",
  ],
  INVALID_JSON: [400, "Provide valid JSON."],
  INVALID_INPUT: [400, "Check the request parameters and fields."],
  MULTIPART_REQUIRED: [415, "Send a multipart image and purpose."],
  INVALID_IMAGE: [
    415,
    "Choose a valid static JPEG, PNG or WebP up to 24 megapixels.",
  ],
  IMAGE_TOO_LARGE: [413, "Images must be at most 5 MiB."],
  UPLOAD_UNAVAILABLE: [503, "Image hosting is not configured."],
  UPLOAD_FAILED: [502, "Image hosting failed. Please retry."],
  INVALID_LINK: [
    400,
    "This verification link is invalid, expired or already used. Request a new link.",
  ],
  UNAUTHORIZED: [401, "Sign in with valid credentials."],
  FORBIDDEN: [403, "You do not have permission for this action."],
  NOT_FOUND: [404, "Resource not found."],
  CONFLICT: [409, "A record with these details already exists."],
  PAYLOAD_TOO_LARGE: [413, "JSON bodies cannot exceed 32 KB."],
  UNSUPPORTED_MEDIA_TYPE: [415, "Use application/json."],
  RATE_LIMITED: [429, "Too many requests. Try again later."],
  DATABASE_UNAVAILABLE: [503, "Database unavailable. Please retry."],
  INTERNAL_ERROR: [500, "An unexpected error occurred."],
} as const;
export function fail(res: Response, code: keyof typeof failures) {
  const [status, message] = failures[code];
  res
    .status(status)
    .json({ error: { code, message, requestId: res.locals.requestId } });
}
export const notFound: RequestHandler = (_, res) => fail(res, "NOT_FOUND");
export const errors: ErrorRequestHandler = (err, _, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.name?.startsWith("Mongo")) return fail(res, "COMMENTS_UNAVAILABLE");
  if (err instanceof ZodError || err instanceof URIError)
    return fail(res, "INVALID_INPUT");
  if (err?.type === "entity.parse.failed") return fail(res, "INVALID_JSON");
  if (err?.status === 413) return fail(res, "PAYLOAD_TOO_LARGE");
  if (err?.status === 415) return fail(res, "UNSUPPORTED_MEDIA_TYPE");
  if (err?.status === 400) return fail(res, "INVALID_INPUT");
  if (err?.code === "23503") return fail(res, "NOT_FOUND");
  if (err?.code === "23505") return fail(res, "CONFLICT");
  fail(res, "INTERNAL_ERROR");
};
