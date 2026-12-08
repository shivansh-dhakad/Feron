import { AppError } from "./errors.js";

export interface HttpGetOptions {
  timeoutMs: number;
  /** Additional attempts after the first. Only network errors and 5xx are retried. */
  retries?: number;
  retryDelayMs?: number;
  headers?: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET with a hard timeout and controlled, bounded retries (idempotent requests only).
 * Throws AppError(UPSTREAM_TIMEOUT | UPSTREAM_UNAVAILABLE) on failure.
 */
export async function httpGet(url: string, opts: HttpGetOptions): Promise<Response> {
  const retries = opts.retries ?? 0;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: opts.headers });
      if (res.status >= 500 && attempt < retries) {
        lastError = new Error(`Upstream responded ${res.status}`);
      } else {
        return res;
      }
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep((opts.retryDelayMs ?? 150) * 2 ** attempt);
  }

  const aborted = lastError instanceof Error && lastError.name === "AbortError";
  throw new AppError(
    aborted ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
    aborted ? `Upstream timed out after ${opts.timeoutMs}ms` : "Upstream is unreachable",
  );
}
