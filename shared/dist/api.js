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
export const ApiMetaSchema = z.object({
    requestId: z.string().min(1),
    timestamp: z.string().datetime(),
});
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
export const apiSuccessSchema = (data) => z.object({ success: z.literal(true), data, meta: ApiMetaSchema });
/** Paginated collection convention, reserved for later phases. */
export const PageInfoSchema = z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(200),
    total: z.number().int().min(0),
});
//# sourceMappingURL=api.js.map