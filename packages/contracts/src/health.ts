import { z } from "zod";
import { apiSuccessSchema } from "./api.js";

export const DependencyNameSchema = z.enum([
  "postgres",
  "redis",
  "qdrant",
  "intelligence",
]);
export type DependencyName = z.infer<typeof DependencyNameSchema>;

export const DependencyCheckSchema = z.object({
  name: z.string().min(1),
  status: z.enum(["up", "down"]),
  latencyMs: z.number().nonnegative().nullable(),
  error: z.string().optional(),
});
export type DependencyCheck = z.infer<typeof DependencyCheckSchema>;

export const LivenessDataSchema = z.object({
  status: z.literal("alive"),
  service: z.string(),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
});
export type LivenessData = z.infer<typeof LivenessDataSchema>;

export const ReadinessDataSchema = z.object({
  status: z.enum(["ready", "not_ready"]),
  service: z.string(),
  version: z.string(),
  checks: z.array(DependencyCheckSchema),
});
export type ReadinessData = z.infer<typeof ReadinessDataSchema>;

export const LivenessResponseSchema = apiSuccessSchema(LivenessDataSchema);
export const ReadinessResponseSchema = apiSuccessSchema(ReadinessDataSchema);
