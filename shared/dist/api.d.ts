import { z } from "zod";
/**
 * Shared API response conventions.
 *
 * Every JSON response from the application API (and the intelligence service)
 * uses one of two envelopes: success or error. Clients branch on `success`.
 */
export declare const ErrorCodeSchema: z.ZodEnum<["VALIDATION_ERROR", "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "PAYLOAD_TOO_LARGE", "RATE_LIMITED", "UPSTREAM_TIMEOUT", "UPSTREAM_UNAVAILABLE", "INTERNAL_ERROR"]>;
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export declare const ApiMetaSchema: z.ZodObject<{
    requestId: z.ZodString;
    timestamp: z.ZodString;
}, "strip", z.ZodTypeAny, {
    requestId: string;
    timestamp: string;
}, {
    requestId: string;
    timestamp: string;
}>;
export type ApiMeta = z.infer<typeof ApiMetaSchema>;
export declare const ApiErrorBodySchema: z.ZodObject<{
    code: z.ZodEnum<["VALIDATION_ERROR", "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "PAYLOAD_TOO_LARGE", "RATE_LIMITED", "UPSTREAM_TIMEOUT", "UPSTREAM_UNAVAILABLE", "INTERNAL_ERROR"]>;
    message: z.ZodString;
    details: z.ZodOptional<z.ZodUnknown>;
}, "strip", z.ZodTypeAny, {
    code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
    message: string;
    details?: unknown;
}, {
    code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
    message: string;
    details?: unknown;
}>;
export declare const ApiErrorSchema: z.ZodObject<{
    success: z.ZodLiteral<false>;
    error: z.ZodObject<{
        code: z.ZodEnum<["VALIDATION_ERROR", "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "PAYLOAD_TOO_LARGE", "RATE_LIMITED", "UPSTREAM_TIMEOUT", "UPSTREAM_UNAVAILABLE", "INTERNAL_ERROR"]>;
        message: z.ZodString;
        details: z.ZodOptional<z.ZodUnknown>;
    }, "strip", z.ZodTypeAny, {
        code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
        message: string;
        details?: unknown;
    }, {
        code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
        message: string;
        details?: unknown;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: false;
    error: {
        code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
        message: string;
        details?: unknown;
    };
    meta: {
        requestId: string;
        timestamp: string;
    };
}, {
    success: false;
    error: {
        code: "VALIDATION_ERROR" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "UPSTREAM_TIMEOUT" | "UPSTREAM_UNAVAILABLE" | "INTERNAL_ERROR";
        message: string;
        details?: unknown;
    };
    meta: {
        requestId: string;
        timestamp: string;
    };
}>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export declare const apiSuccessSchema: <T extends z.ZodTypeAny>(data: T) => z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: T;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, z.objectUtil.addQuestionMarks<z.baseObjectOutputType<{
    success: z.ZodLiteral<true>;
    data: T;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}>, any> extends infer T_1 ? { [k in keyof T_1]: T_1[k]; } : never, z.baseObjectInputType<{
    success: z.ZodLiteral<true>;
    data: T;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}> extends infer T_2 ? { [k_1 in keyof T_2]: T_2[k_1]; } : never>;
export type ApiSuccess<T> = {
    success: true;
    data: T;
    meta: ApiMeta;
};
export type ApiResponse<T> = ApiSuccess<T> | ApiError;
/** Paginated collection convention, reserved for later phases. */
export declare const PageInfoSchema: z.ZodObject<{
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    page: number;
    pageSize: number;
    total: number;
}, {
    page: number;
    pageSize: number;
    total: number;
}>;
export type PageInfo = z.infer<typeof PageInfoSchema>;
