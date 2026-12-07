import { ApiErrorSchema, type ApiMeta } from "@maintiq/contracts";
import type { ZodTypeAny, z } from "zod";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";
const DEFAULT_TIMEOUT_MS = 10_000;

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly kind: "network" | "timeout" | "api" | "invalid_response",
    readonly status?: number,
    readonly code?: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export interface ApiGetOptions<S extends ZodTypeAny> {
  schema: S;
  /** HTTP statuses whose body should still be parsed with `schema` (e.g. 503 readiness reports). */
  acceptStatuses?: number[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function apiGet<S extends ZodTypeAny>(path: string, opts: ApiGetOptions<S>): Promise<z.infer<S>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  opts.signal?.addEventListener("abort", () => controller.abort(), { once: true });

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { signal: controller.signal, headers: { accept: "application/json" } });
  } catch (err) {
    if (controller.signal.aborted && controller.signal.reason === "timeout") {
      throw new ApiClientError("The request timed out", "timeout");
    }
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("Unable to reach the MaintIQ API", "network");
  } finally {
    clearTimeout(timer);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiClientError("The server returned an unreadable response", "invalid_response", res.status);
  }

  if (res.ok || opts.acceptStatuses?.includes(res.status)) {
    const parsed = opts.schema.safeParse(body);
    if (!parsed.success) throw new ApiClientError("The server response did not match the expected format", "invalid_response", res.status);
    return parsed.data;
  }

  const err = ApiErrorSchema.safeParse(body);
  if (err.success) {
    throw new ApiClientError(err.data.error.message, "api", res.status, err.data.error.code, (err.data.meta as ApiMeta).requestId);
  }
  throw new ApiClientError(`Request failed with status ${res.status}`, "api", res.status);
}
