import { ReadinessResponseSchema, type ReadinessData } from "@maintiq/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";

export const healthKeys = { ready: ["health", "ready"] as const };

/** Readiness is a report: HTTP 503 still carries a valid body describing which dependency is down. */
export async function fetchReadiness(signal?: AbortSignal): Promise<ReadinessData> {
  const res = await apiGet("/health/ready", { schema: ReadinessResponseSchema, acceptStatuses: [503], signal });
  return res.data;
}

export function useReadiness() {
  return useQuery({
    queryKey: healthKeys.ready,
    queryFn: ({ signal }) => fetchReadiness(signal),
    refetchInterval: 30_000,
    retry: 1,
  });
}
