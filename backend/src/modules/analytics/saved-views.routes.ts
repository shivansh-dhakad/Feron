import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/respond.js";
import { getAuthContext } from "../../middleware/authenticate.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requirePermission } from "../../middleware/require-permission.js";
import type { AuthRepository } from "../auth/auth.repository.js";
import type { RequestHandler } from "express";

const CreateInput = z.object({
  name: z.string().trim().min(1).max(160),
  page: z.string().trim().max(240).optional().nullable(),
  filters: z.record(z.any()).optional().nullable(),
  annotations: z.array(z.any()).optional().nullable(),
});

const PatchInput = CreateInput.partial().refine((value) => Object.keys(value).length > 0, "Provide at least one field");

export function savedViewsRoutes(prisma: PrismaClient, repo: AuthRepository, csrf: RequestHandler): Router {
  const router = Router();

  router.get(
    "/",
    requirePermission("reports:read", repo),
    asyncHandler(async (req, res) => {
      const auth = getAuthContext(res).auth;
      const organizationId = auth.activeOrganization.organizationId;
      const userId = auth.user.id;
      const page = typeof req.query["page"] === "string" ? req.query["page"] : undefined;
      const items = await prisma.savedView.findMany({
        where: { organizationId, userId, ...(page ? { page } : {}) },
        orderBy: { updatedAt: "desc" },
        take: 100,
      });
      sendSuccess(res, { items });
    }),
  );

  router.post(
    "/",
    csrf,
    requirePermission("reports:create", repo),
    asyncHandler(async (req, res) => {
      const auth = getAuthContext(res).auth;
      const organizationId = auth.activeOrganization.organizationId;
      const userId = auth.user.id;
      const input = CreateInput.parse(req.body);
      const created = await prisma.savedView.create({
        data: {
          organizationId,
          userId,
          name: input.name,
          page: input.page ?? null,
          filters: input.filters ? (input.filters as Prisma.InputJsonValue) : undefined,
          annotations: input.annotations ? (input.annotations as Prisma.InputJsonValue) : undefined,
        },
      });
      sendSuccess(res, created, 201);
    }),
  );

  router.patch(
    "/:id",
    csrf,
    requirePermission("reports:create", repo),
    asyncHandler(async (req, res) => {
      const auth = getAuthContext(res).auth;
      const organizationId = auth.activeOrganization.organizationId;
      const userId = auth.user.id;
      const id = String(req.params["id"]);
      const found = await prisma.savedView.findFirst({ where: { id, organizationId, userId } });
      if (!found) throw new AppError("NOT_FOUND", "Saved view not found");
      const input = PatchInput.parse(req.body);
      const updated = await prisma.savedView.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.page !== undefined ? { page: input.page } : {}),
          ...(input.filters !== undefined ? { filters: input.filters ? (input.filters as Prisma.InputJsonValue) : Prisma.JsonNull } : {}),
          ...(input.annotations !== undefined ? { annotations: input.annotations ? (input.annotations as Prisma.InputJsonValue) : Prisma.JsonNull } : {}),
        },
      });
      sendSuccess(res, updated);
    }),
  );

  router.delete(
    "/:id",
    csrf,
    requirePermission("reports:create", repo),
    asyncHandler(async (req, res) => {
      const auth = getAuthContext(res).auth;
      const organizationId = auth.activeOrganization.organizationId;
      const userId = auth.user.id;
      const id = String(req.params["id"]);
      const found = await prisma.savedView.findFirst({ where: { id, organizationId, userId } });
      if (!found) throw new AppError("NOT_FOUND", "Saved view not found");
      await prisma.savedView.delete({ where: { id } });
      sendSuccess(res, { id });
    }),
  );

  return router;
}