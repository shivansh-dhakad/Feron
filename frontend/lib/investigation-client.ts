import { z } from "zod";
import { apiGet, apiMutate } from "./api";
import { InvestigationSchema } from "./workspace";

export const RunResultSchema = z.object({
  investigationId: z.string(),
  summary: z.string(),
  predictedFault: z.string().nullable(),
  rootCauseHypotheses: z.array(z.object({ finding: z.string(), evidenceIds: z.array(z.string()), uncertainty: z.string() })),
  missingInformation: z.array(z.string()),
  suggestedInspections: z.array(z.object({ finding: z.string(), evidenceIds: z.array(z.string()) })),
  sourceCitations: z.array(z.object({ evidenceId: z.string(), sourceType: z.string(), citation: z.record(z.unknown()) })),
  evidence: z.array(z.object({ evidenceId: z.string(), sourceType: z.string(), content: z.string(), citation: z.record(z.unknown()) })),
  limitations: z.array(z.string()),
  abstained: z.boolean(),
  requiresHumanApproval: z.literal(true),
});

export type RunResult = z.infer<typeof RunResultSchema>;

const InvestigationResponseSchema = z.object({ success: z.literal(true), data: InvestigationSchema }).passthrough();
const RunResponseSchema = z.object({ success: z.literal(true), data: RunResultSchema }).passthrough();
const FeedbackResponseSchema = z.object({ success: z.literal(true), data: InvestigationSchema }).passthrough();

export async function createInvestigation(machineId: string, title: string) {
  const created = await apiMutate("POST", "/investigations", {
    schema: InvestigationResponseSchema,
    body: { machineId, title: title.slice(0, 240) },
  });
  return created.data;
}

export async function runInvestigationQuery(id: string, query: string, signal?: number[]) {
  const response = await apiMutate("POST", `/investigations/${id}/investigate`, {
    schema: RunResponseSchema,
    body: signal
      ? { query, signal, samplingFrequencyHz: 2048, sensorMetadata: { source: "engineer-workspace" } }
      : { query },
    timeoutMs: 120_000,
  });
  return response.data;
}

export async function loadInvestigationResult(id: string): Promise<RunResult | null> {
  const response = await apiGet(`/investigations/${id}`, {
    schema: z.object({ success: z.literal(true), data: InvestigationSchema }).passthrough(),
  });
  const parsed = RunResultSchema.safeParse(response.data.result);
  return parsed.success ? parsed.data : null;
}

export async function saveInvestigationFeedback(id: string, feedback: string) {
  await apiMutate("POST", `/investigations/${id}/feedback`, {
    schema: FeedbackResponseSchema,
    body: { feedback },
  });
}

export async function approveInvestigation(id: string) {
  await apiMutate("PATCH", `/investigations/${id}/approve`, { schema: InvestigationResponseSchema });
}
