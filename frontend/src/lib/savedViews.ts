import { z } from "zod";
import { apiGet, apiMutate } from "./api";

const SavedViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  page: z.string().nullable().optional(),
  filters: z.unknown().nullable().optional(),
  annotations: z.unknown().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
}).passthrough();

const Envelope = <S extends z.ZodTypeAny>(data: S) => z.object({ success: z.literal(true), data, meta: z.any().optional() });
const ListSchema = Envelope(z.object({ items: z.array(SavedViewSchema) }).passthrough());

export type SavedView = z.infer<typeof SavedViewSchema>;

export async function listSavedViews(page?: string): Promise<SavedView[]> {
  const path = page ? `/saved-views?page=${encodeURIComponent(page)}` : "/saved-views";
  const response = await apiGet(path, { schema: ListSchema });
  return response.data.items;
}

export async function createSavedView(input: { name: string; page?: string | null; filters?: unknown; annotations?: unknown }): Promise<SavedView> {
  const response = await apiMutate("POST", "/saved-views", { schema: Envelope(SavedViewSchema), body: input });
  return response.data;
}

export async function updateSavedView(id: string, input: Partial<{ name: string; page: string | null; filters: unknown; annotations: unknown }>): Promise<SavedView> {
  const response = await apiMutate("PATCH", `/saved-views/${id}`, { schema: Envelope(SavedViewSchema), body: input });
  return response.data;
}

export async function deleteSavedView(id: string): Promise<void> {
  await apiMutate("DELETE", `/saved-views/${id}`, { schema: Envelope(z.any()) });
}