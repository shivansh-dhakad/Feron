import type { DependencyCheck } from "@maintiq/contracts";

export interface DependencyProbe {
  name: string;
  /** Resolves when healthy; rejects with an Error when not. */
  check(): Promise<void>;
}

/** Runs a probe with a hard timeout and converts the outcome to a DependencyCheck. */
export async function runProbe(probe: DependencyProbe, timeoutMs: number): Promise<DependencyCheck> {
  const started = performance.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      probe.check(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
    return { name: probe.name, status: "up", latencyMs: Math.round(performance.now() - started) };
  } catch (err) {
    return {
      name: probe.name,
      status: "down",
      latencyMs: null,
      error: err instanceof Error ? err.message : "unknown error",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
