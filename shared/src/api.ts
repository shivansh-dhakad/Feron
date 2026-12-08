import { z } from "zod";

/**
 * Shared API response conventions.
 *
 * Every JSON response from the application API (and the intelligence service)
 * uses one of two envelopes: success or error. Clients branch on `success`.
 */
export const ErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PAYLOAD_TOO_LARGE",
  "RATE_LIMITED",
  "UPSTREAM_TIMEOUT",
  "UPSTREAM_UNAVAILABLE",
  "INTERNAL_ERROR",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiMetaSchema = z.object({
  requestId: z.string().min(1),
  timestamp: z.string().datetime(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export const ApiErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  details: z.unknown().optional(),
});

export const ApiErrorSchema = z.object({
  success: z.literal(false),
  error: ApiErrorBodySchema,
  meta: ApiMetaSchema,
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const apiSuccessSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data, meta: ApiMetaSchema });

export type ApiSuccess<T> = { success: true; data: T; meta: ApiMeta };
export type ApiResponse<T> = ApiSuccess<T> | ApiError;

/** Paginated collection convention, reserved for later phases. */
export const PageInfoSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(200),
  total: z.number().int().min(0),
});
export type PageInfo = z.infer<typeof PageInfoSchema>;
