import { z } from "zod";
export declare const DependencyNameSchema: z.ZodEnum<["postgres", "redis", "qdrant", "intelligence"]>;
export type DependencyName = z.infer<typeof DependencyNameSchema>;
export declare const DependencyCheckSchema: z.ZodObject<{
    name: z.ZodString;
    status: z.ZodEnum<["up", "down"]>;
    latencyMs: z.ZodNullable<z.ZodNumber>;
    error: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    status: "up" | "down";
    name: string;
    latencyMs: number | null;
    error?: string | undefined;
}, {
    status: "up" | "down";
    name: string;
    latencyMs: number | null;
    error?: string | undefined;
}>;
export type DependencyCheck = z.infer<typeof DependencyCheckSchema>;
export declare const LivenessDataSchema: z.ZodObject<{
    status: z.ZodLiteral<"alive">;
    service: z.ZodString;
    version: z.ZodString;
    uptimeSeconds: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    status: "alive";
    service: string;
    version: string;
    uptimeSeconds: number;
}, {
    status: "alive";
    service: string;
    version: string;
    uptimeSeconds: number;
}>;
export type LivenessData = z.infer<typeof LivenessDataSchema>;
export declare const ReadinessDataSchema: z.ZodObject<{
    status: z.ZodEnum<["ready", "not_ready"]>;
    service: z.ZodString;
    version: z.ZodString;
    checks: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        status: z.ZodEnum<["up", "down"]>;
        latencyMs: z.ZodNullable<z.ZodNumber>;
        error: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status: "up" | "down";
        name: string;
        latencyMs: number | null;
        error?: string | undefined;
    }, {
        status: "up" | "down";
        name: string;
        latencyMs: number | null;
        error?: string | undefined;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    status: "ready" | "not_ready";
    service: string;
    version: string;
    checks: {
        status: "up" | "down";
        name: string;
        latencyMs: number | null;
        error?: string | undefined;
    }[];
}, {
    status: "ready" | "not_ready";
    service: string;
    version: string;
    checks: {
        status: "up" | "down";
        name: string;
        latencyMs: number | null;
        error?: string | undefined;
    }[];
}>;
export type ReadinessData = z.infer<typeof ReadinessDataSchema>;
export declare const LivenessResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        status: z.ZodLiteral<"alive">;
        service: z.ZodString;
        version: z.ZodString;
        uptimeSeconds: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        status: "alive";
        service: string;
        version: string;
        uptimeSeconds: number;
    }, {
        status: "alive";
        service: string;
        version: string;
        uptimeSeconds: number;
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
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        status: "alive";
        service: string;
        version: string;
        uptimeSeconds: number;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        status: "alive";
        service: string;
        version: string;
        uptimeSeconds: number;
    };
}>;
export declare const ReadinessResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        status: z.ZodEnum<["ready", "not_ready"]>;
        service: z.ZodString;
        version: z.ZodString;
        checks: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            status: z.ZodEnum<["up", "down"]>;
            latencyMs: z.ZodNullable<z.ZodNumber>;
            error: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }, {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        status: "ready" | "not_ready";
        service: string;
        version: string;
        checks: {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }[];
    }, {
        status: "ready" | "not_ready";
        service: string;
        version: string;
        checks: {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }[];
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
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        status: "ready" | "not_ready";
        service: string;
        version: string;
        checks: {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }[];
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        status: "ready" | "not_ready";
        service: string;
        version: string;
        checks: {
            status: "up" | "down";
            name: string;
            latencyMs: number | null;
            error?: string | undefined;
        }[];
    };
}>;
