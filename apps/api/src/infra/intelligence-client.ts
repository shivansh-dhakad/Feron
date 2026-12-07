import { LivenessResponseSchema, type LivenessData } from "@maintiq/contracts";
import { httpGet } from "../lib/http.js";
import { AppError } from "../lib/errors.js";

/** Thin client for the Python intelligence service. Business calls are added in later phases. */
export class IntelligenceClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
    private readonly maxRetries: number,
  ) {}

  async liveness(): Promise<LivenessData> {
    const res = await httpGet(`${this.baseUrl}/health/live`, {
      timeoutMs: this.timeoutMs,
      retries: this.maxRetries,
    });
    if (!res.ok) throw new AppError("UPSTREAM_UNAVAILABLE", `Intelligence service responded ${res.status}`);
    const parsed = LivenessResponseSchema.safeParse(await res.json());
    if (!parsed.success) throw new AppError("UPSTREAM_UNAVAILABLE", "Intelligence service returned an invalid response");
    return parsed.data.data;
  }
}
