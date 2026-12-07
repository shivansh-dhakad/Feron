import { z } from "zod";

const csv = (value: string) =>
  value.split(",").map((s) => s.trim()).filter(Boolean);

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  API_HOST: z.string().default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z.string().default("http://localhost:5173").transform(csv),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30_000),
  HEALTH_PROBE_TIMEOUT_MS: z.coerce.number().int().min(200).default(2_000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  QDRANT_URL: z.string().url(),
  QDRANT_API_KEY: z.string().optional().transform((v) => (v ? v : undefined)),
  INTELLIGENCE_URL: z.string().url(),
  INTELLIGENCE_TIMEOUT_MS: z.coerce.number().int().min(200).default(3_000),
  INTELLIGENCE_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(1),
});

export type Env = z.infer<typeof EnvSchema>;

/** Parses and validates configuration. Throws a readable error listing every problem. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  return result.data;
}
