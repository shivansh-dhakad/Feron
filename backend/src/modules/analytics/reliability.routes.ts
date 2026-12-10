import { Router } from "express";
import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { sendSuccess } from "../../lib/respond.js";
import { getAuthContext } from "../../middleware/authenticate.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requirePermission } from "../../middleware/require-permission.js";
import type { AuthRepository } from "../auth/auth.repository.js";

const FAULT_CLASSES = ["healthy", "bearing_fault", "imbalance", "looseness", "misalignment"] as const;
const DAY_MS = 86_400_000;
const FALSE_HEALTHY_WINDOW_DAYS = 30;
const RECURRENCE_WINDOW_DAYS = 90;

const Query = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  machineId: z.string().uuid().optional(),
  line: z.string().max(240).optional(),
  criticality: z.coerce.number().int().min(1).max(5).optional(),
  faultClass: z.string().max(64).optional(),
});

type Filters = z.infer<typeof Query>;
type MachineRow = {
  id: string;
  name: string;
  category: string;
  manufacturer: string | null;
  model: string | null;
  location: string | null;
  criticality: number;
};
type DiagnosticRow = {
  id: string;
  machineId: string;
  faultClass: string | null;
  confidence: number | null;
  result: unknown;
  status: string;
  createdAt: Date;
};
type CaseRow = {
  id: string;
  machineId: string;
  diagnosticId: string | null;
  title: string;
  description: string | null;
  resolution: string | null;
  status: string;
  occurredAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
};
type ClassCount = { faultClass: string; count: number };

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function lineOf(machine: MachineRow): string {
  return machine.location?.trim() || "Unassigned";
}

function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function monthRange(from: Date, to: Date): string[] {
  const keys: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  while (cursor <= end && keys.length < 60) {
    keys.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
}

function faultClassOf(diagnostic: DiagnosticRow): string {
  return diagnostic.faultClass?.trim() || "unknown";
}

function isFlagged(diagnostic: DiagnosticRow): boolean {
  return diagnostic.status === "COMPLETED" && Boolean(diagnostic.faultClass) && diagnostic.faultClass !== "healthy";
}

function modelVersionOf(diagnostic: DiagnosticRow): string {
  const result = diagnostic.result;
  if (result && typeof result === "object" && "modelVersion" in result) {
    const version = (result as { modelVersion?: unknown }).modelVersion;
    if (typeof version === "string" && version) return version;
  }
  return "Not recorded";
}

/** Heuristic prioritisation score. This is not a failure probability and not a remaining-useful-life estimate. */
export function heuristicRiskScore(input: {
  recentFlagRate: number;
  flaggedTotal: number;
  criticality: number;
  recency: number;
  openCase: boolean;
}): number {
  const rate = Math.min(1, Math.max(0, input.recentFlagRate));
  const recurrence = Math.min(1, input.flaggedTotal / 4);
  const criticality = Math.min(1, Math.max(0, input.criticality / 5));
  const recency = Math.min(1, Math.max(0, input.recency));
  const openCase = input.openCase ? 1 : 0;
  return Math.round(100 * (0.3 * rate + 0.2 * recurrence + 0.15 * criticality + 0.25 * recency + 0.1 * openCase));
}

export function detectChangePoint(values: number[]): { index: number; before: number; after: number } | null {
  if (values.length < 6) return null;
  let best: { index: number; before: number; after: number; difference: number } | null = null;
  for (let index = 3; index <= values.length - 3; index += 1) {
    const before = mean(values.slice(0, index));
    const after = mean(values.slice(index));
    const difference = Math.abs(after - before);
    if (!best || difference > best.difference) best = { index, before, after, difference };
  }
  if (!best) return null;
  const spread = standardDeviation(values);
  const threshold = Math.max(1, spread * 1.5);
  if (best.difference < threshold) return null;
  return { index: best.index, before: round(best.before), after: round(best.after) };
}

function confidenceBuckets(diagnostics: DiagnosticRow[]) {
  const buckets = [
    { bucket: "Below 0.60", min: 0, max: 0.6 },
    { bucket: "0.60 – 0.70", min: 0.6, max: 0.7 },
    { bucket: "0.70 – 0.80", min: 0.7, max: 0.8 },
    { bucket: "0.80 – 0.90", min: 0.8, max: 0.9 },
    { bucket: "0.90 – 1.00", min: 0.9, max: 1.01 },
  ];
  return buckets.map(({ bucket, min, max }) => ({
    bucket,
    count: diagnostics.filter((item) => item.confidence != null && item.confidence >= min && item.confidence < max).length,
  }));
}

function weeklyFlagSeries(diagnostics: DiagnosticRow[], weeks: number) {
  const now = Date.now();
  const series: { weekStart: string; flagged: number; total: number }[] = [];
  for (let index = weeks - 1; index >= 0; index -= 1) {
    const start = now - (index + 1) * 7 * DAY_MS;
    const end = now - index * 7 * DAY_MS;
    const items = diagnostics.filter((item) => item.createdAt.getTime() >= start && item.createdAt.getTime() < end);
    series.push({
      weekStart: new Date(start).toISOString().slice(0, 10),
      flagged: items.filter(isFlagged).length,
      total: items.filter((item) => item.status === "COMPLETED").length,
    });
  }
  return series;
}

function summarizeKpis(
  machines: MachineRow[],
  allMachines: MachineRow[],
  diagnostics: DiagnosticRow[],
  cases: CaseRow[],
) {
  const completed = diagnostics.filter((item) => item.status === "COMPLETED");
  const flagged = completed.filter(isFlagged);
  const healthy = completed.filter((item) => item.faultClass === "healthy");
  const assessedMachineIds = new Set(completed.map((item) => item.machineId));
  const flaggedMachineIds = new Set(flagged.map((item) => item.machineId));
  const caseMachineIds = new Set(cases.map((item) => item.machineId));
  const resolutionHours = cases
    .filter((item) => item.occurredAt && item.resolvedAt)
    .map((item) => (item.resolvedAt!.getTime() - item.occurredAt!.getTime()) / 3_600_000)
    .filter((hours) => hours >= 0);
  const resolvedCases = cases.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED").length;
  return {
    machines: {
      total: allMachines.length,
      inScope: machines.length,
      assessed: assessedMachineIds.size,
      withFlag: flaggedMachineIds.size,
      withCase: caseMachineIds.size,
    },
    diagnostics: {
      total: diagnostics.length,
      completed: completed.length,
      flagged: flagged.length,
      healthy: healthy.length,
      flaggedRate: completed.length ? round((flagged.length / completed.length) * 100) : 0,
      machinesWithFlagRate: assessedMachineIds.size ? round((flaggedMachineIds.size / assessedMachineIds.size) * 100) : 0,
    },
    cases: {
      total: cases.length,
      open: cases.filter((item) => item.status === "OPEN").length,
      resolved: resolvedCases,
      mttrHours: resolutionHours.length ? round(mean(resolutionHours)) : null,
      medianResolutionHours: resolutionHours.length ? round(median(resolutionHours)) : null,
    },
  };
}

async function loadData(prisma: PrismaClient, organizationId: string, filters: Filters) {
  const to = filters.to ?? new Date();
  const from = filters.from ?? new Date(to.getTime() - 180 * DAY_MS);

  const allMachines = (await prisma.machine.findMany({
    where: { organizationId },
    select: { id: true, name: true, category: true, manufacturer: true, model: true, location: true, criticality: true },
    orderBy: { name: "asc" },
  })) as MachineRow[];

  const machines = allMachines.filter((machine) => {
    if (filters.machineId && machine.id !== filters.machineId) return false;
    if (filters.line && lineOf(machine) !== filters.line) return false;
    if (filters.criticality && machine.criticality !== filters.criticality) return false;
    return true;
  });
  const machineIds = machines.map((machine) => machine.id);

  const diagnosticWhere: Prisma.DiagnosticWhereInput = {
    organizationId,
    ...(machineIds.length === machines.length ? {} : { machineId: { in: machineIds } }),
    createdAt: { gte: from, lte: to },
    ...(filters.faultClass ? { faultClass: filters.faultClass } : {}),
  };
  const diagnostics = (await prisma.diagnostic.findMany({
    where: diagnosticWhere,
    orderBy: { createdAt: "asc" },
    take: 20_000,
    select: { id: true, machineId: true, faultClass: true, confidence: true, result: true, status: true, createdAt: true },
  })) as DiagnosticRow[];

  const caseWhere: Prisma.MaintenanceCaseWhereInput = {
    organizationId,
    ...(machineIds.length === machines.length ? {} : { machineId: { in: machineIds } }),
    OR: [
      { occurredAt: { gte: from, lte: to } },
      { occurredAt: null, createdAt: { gte: from, lte: to } },
    ],
  };
  const cases = (await prisma.maintenanceCase.findMany({
    where: caseWhere,
    orderBy: { createdAt: "asc" },
    take: 20_000,
    select: {
      id: true, machineId: true, diagnosticId: true, title: true, description: true,
      resolution: true, status: true, occurredAt: true, resolvedAt: true, createdAt: true,
    },
  })) as CaseRow[];

  return { to, from, allMachines, machines, diagnostics, cases };
}

export function reliabilityRoutes(prisma: PrismaClient, repo: AuthRepository): Router {
  const router = Router();
  router.use(requirePermission("reports:read", repo));

  router.get(
    "/reliability",
    asyncHandler(async (req, res) => {
      const filters = Query.parse(req.query);
      const organizationId = getAuthContext(res).auth.activeOrganization.organizationId;
      const { to, from, allMachines, machines, diagnostics, cases } = await loadData(prisma, organizationId, filters);
      const duration = to.getTime() - from.getTime();
      const previousFilters: Filters = {
        ...filters,
        from: new Date(from.getTime() - duration),
        to: new Date(from.getTime()),
      };
      const previous = await loadData(prisma, organizationId, previousFilters);
      const previousPeriod = summarizeKpis(previous.machines, previous.allMachines, previous.diagnostics, previous.cases);

      const machineById = new Map(machines.map((machine) => [machine.id, machine]));
      const allMachineById = new Map(allMachines.map((machine) => [machine.id, machine]));
      const completed = diagnostics.filter((item) => item.status === "COMPLETED");
      const flagged = completed.filter(isFlagged);
      const healthy = completed.filter((item) => item.faultClass === "healthy");

      const assessedMachineIds = new Set(completed.map((item) => item.machineId));
      const flaggedMachineIds = new Set(flagged.map((item) => item.machineId));
      const caseMachineIds = new Set(cases.map((item) => item.machineId));

      const faultDistribution: ClassCount[] = FAULT_CLASSES.map((faultClass) => ({
        faultClass,
        count: completed.filter((item) => faultClassOf(item) === faultClass).length,
      }));
      const otherClasses = [...new Set(completed.map(faultClassOf))].filter(
        (faultClass) => !(FAULT_CLASSES as readonly string[]).includes(faultClass),
      );
      for (const faultClass of otherClasses) {
        faultDistribution.push({ faultClass, count: completed.filter((item) => faultClassOf(item) === faultClass).length });
      }

      const resolutionHours = cases
        .filter((item) => item.occurredAt && item.resolvedAt)
        .map((item) => (item.resolvedAt!.getTime() - item.occurredAt!.getTime()) / 3_600_000)
        .filter((hours) => hours >= 0);
      const resolvedCases = cases.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED").length;

      const periodDays = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS));
      const months = monthRange(from, to);
      const monthly = months.map((month) => {
        const monthDiagnostics = completed.filter((item) => monthKey(item.createdAt) === month);
        const row: Record<string, string | number> = {
          month,
          total: monthDiagnostics.length,
          flagged: monthDiagnostics.filter(isFlagged).length,
        };
        for (const faultClass of FAULT_CLASSES) {
          row[faultClass] = monthDiagnostics.filter((item) => faultClassOf(item) === faultClass).length;
        }
        return row;
      });

      const byMachine = machines
        .map((machine) => {
          const items = completed.filter((item) => item.machineId === machine.id);
          const machineFlagged = items.filter(isFlagged);
          return {
            machineId: machine.id,
            name: machine.name,
            line: lineOf(machine),
            criticality: machine.criticality,
            total: items.length,
            flagged: machineFlagged.length,
            healthy: items.filter((item) => item.faultClass === "healthy").length,
            cases: cases.filter((item) => item.machineId === machine.id).length,
            latestFault: machineFlagged.at(-1)?.faultClass ?? null,
            latestFlaggedAt: machineFlagged.at(-1)?.createdAt.toISOString() ?? null,
          };
        })
        .filter((item) => item.total > 0 || item.cases > 0)
        .sort((a, b) => b.flagged - a.flagged || b.cases - a.cases)
        .slice(0, 15);

      const modelMap = new Map<string, {
        manufacturer: string; model: string; machines: Set<string>; flagged: number; healthy: number; cases: number;
      }>();
      for (const machine of machines) {
        const key = `${machine.manufacturer ?? "Unknown"}|${machine.model ?? "Unknown"}`;
        const entry = modelMap.get(key) ?? {
          manufacturer: machine.manufacturer ?? "Unknown",
          model: machine.model ?? "Unknown",
          machines: new Set<string>(),
          flagged: 0,
          healthy: 0,
          cases: 0,
        };
        entry.machines.add(machine.id);
        entry.flagged += flagged.filter((item) => item.machineId === machine.id).length;
        entry.healthy += healthy.filter((item) => item.machineId === machine.id).length;
        entry.cases += cases.filter((item) => item.machineId === machine.id).length;
        modelMap.set(key, entry);
      }
      const byModel = [...modelMap.values()]
        .map((entry) => ({
          manufacturer: entry.manufacturer,
          model: entry.model,
          machines: entry.machines.size,
          flagged: entry.flagged,
          healthy: entry.healthy,
          cases: entry.cases,
        }))
        .sort((a, b) => b.flagged - a.flagged || b.cases - a.cases)
        .slice(0, 12);

      const lineNames = [...new Set(machines.map(lineOf))];
      const byLine = lineNames
        .map((line) => {
          const lineMachines = machines.filter((machine) => lineOf(machine) === line);
          const ids = new Set(lineMachines.map((machine) => machine.id));
          return {
            line,
            machines: lineMachines.length,
            flagged: flagged.filter((item) => ids.has(item.machineId)).length,
            cases: cases.filter((item) => ids.has(item.machineId)).length,
            machinesWithFlag: new Set(flagged.filter((item) => ids.has(item.machineId)).map((item) => item.machineId)).size,
          };
        })
        .sort((a, b) => b.flagged - a.flagged || b.cases - a.cases);

      const recurring = machines
        .map((machine) => {
          const machineFlagged = flagged.filter((item) => item.machineId === machine.id);
          const machineCases = cases.filter((item) => item.machineId === machine.id);
          return {
            machineId: machine.id,
            name: machine.name,
            line: lineOf(machine),
            flagged: machineFlagged.length,
            cases: machineCases.length,
            classes: [...new Set(machineFlagged.map(faultClassOf))],
            lastOccurredAt: (machineCases.at(-1)?.occurredAt ?? machineCases.at(-1)?.createdAt ?? machineFlagged.at(-1)?.createdAt)?.toISOString() ?? null,
          };
        })
        .filter((item) => item.flagged >= 2 || item.cases >= 2)
        .sort((a, b) => b.flagged + b.cases - (a.flagged + a.cases))
        .slice(0, 15);

      const lastCaseByMachine = new Map<string, CaseRow>();
      for (const item of cases) lastCaseByMachine.set(item.machineId, item);
      const diagnosticById = new Map(completed.map((item) => [item.id, item]));

      const riskItems = machines
        .map((machine) => {
          const machineDiagnostics = completed.filter((item) => item.machineId === machine.id);
          const machineFlagged = machineDiagnostics.filter(isFlagged);
          const recent = machineDiagnostics.filter((item) => item.createdAt.getTime() >= to.getTime() - 90 * DAY_MS);
          const recentFlags = recent.filter(isFlagged);
          const latestFlag = machineFlagged.at(-1);
          const latestCase = lastCaseByMachine.get(machine.id);
          const recency = latestFlag
            ? latestFlag.createdAt.getTime() >= to.getTime() - 30 * DAY_MS
              ? 1
              : latestFlag.createdAt.getTime() >= to.getTime() - 90 * DAY_MS
                ? 0.6
                : 0.2
            : 0;
          const openCase = latestCase?.status === "OPEN";
          const score = heuristicRiskScore({
            recentFlagRate: recent.length ? recentFlags.length / recent.length : 0,
            flaggedTotal: machineFlagged.length,
            criticality: machine.criticality,
            recency,
            openCase,
          });
          return {
            machineId: machine.id,
            name: machine.name,
            line: lineOf(machine),
            criticality: machine.criticality,
            riskScore: machineDiagnostics.length || latestCase ? score : 0,
            assessed: machineDiagnostics.length > 0 || Boolean(latestCase),
            latestFault: latestFlag?.faultClass ?? null,
            latestConfidence: latestFlag?.confidence ?? null,
            latestFlaggedAt: latestFlag?.createdAt.toISOString() ?? null,
            flaggedTotal: machineFlagged.length,
            flaggedRecent: recentFlags.length,
            recentDiagnostics: recent.length,
            openCase,
            basis: latestFlag
              ? `${machineFlagged.length} flagged prediction${machineFlagged.length === 1 ? "" : "s"} in the period`
              : latestCase
                ? "Maintenance record with no linked prediction in the period"
                : "No completed diagnostics in the period",
          };
        })
        .filter((item) => item.assessed)
        .sort((a, b) => b.riskScore - a.riskScore || b.criticality - a.criticality)
        .slice(0, 20);

      const weekly = weeklyFlagSeries(diagnostics, 12);
      const weeklyCounts = weekly.map((week) => week.flagged);
      const changePoint = detectChangePoint(weeklyCounts);
      const weeklyAverage = mean(weeklyCounts);
      const weeklySpread = standardDeviation(weeklyCounts);
      const lastWeek = weekly.at(-1);
      const anomaly = lastWeek && weeklySpread > 0 && lastWeek.flagged > weeklyAverage + 2 * weeklySpread
        ? { weekStart: lastWeek.weekStart, flagged: lastWeek.flagged, average: round(weeklyAverage) }
        : null;

      const earlyWarnings = riskItems
        .filter((item) => item.riskScore >= 55 && item.latestFault && item.latestFault !== "healthy")
        .slice(0, 8)
        .map((item) => ({
          machineId: item.machineId,
          name: item.name,
          message: `${item.latestFault?.replaceAll("_", " ")} predicted with score ${(item.latestConfidence ?? 0).toFixed(2)}. Review with an engineer.`,
          riskScore: item.riskScore,
        }));

      const healthyPredictions = healthy;
      const possibleFalseHealthy = healthyPredictions
        .map((prediction) => {
          const followUp = cases.find(
            (item) =>
              item.machineId === prediction.machineId &&
              (item.occurredAt ?? item.createdAt).getTime() >= prediction.createdAt.getTime() &&
              (item.occurredAt ?? item.createdAt).getTime() <= prediction.createdAt.getTime() + FALSE_HEALTHY_WINDOW_DAYS * DAY_MS,
          );
          return followUp ? prediction : null;
        })
        .filter((item): item is DiagnosticRow => Boolean(item));

      const versionCounts = new Map<string, number>();
      for (const item of completed) versionCounts.set(modelVersionOf(item), (versionCounts.get(modelVersionOf(item)) ?? 0) + 1);

      const resolvedWithTime = cases.filter((item) => item.occurredAt && item.resolvedAt);
      const repeatFailures = resolvedWithTime.filter((item) =>
        cases.some(
          (other) =>
            other.id !== item.id &&
            other.machineId === item.machineId &&
            (other.occurredAt ?? other.createdAt).getTime() > item.resolvedAt!.getTime() &&
            (other.occurredAt ?? other.createdAt).getTime() <= item.resolvedAt!.getTime() + RECURRENCE_WINDOW_DAYS * DAY_MS,
        ),
      );

      const byLineMaintenance = lineNames
        .map((line) => {
          const ids = new Set(machines.filter((machine) => lineOf(machine) === line).map((machine) => machine.id));
          const lineCases = cases.filter((item) => ids.has(item.machineId));
          const lineResolved = lineCases.filter((item) => item.occurredAt && item.resolvedAt);
          const hours = lineResolved.map((item) => (item.resolvedAt!.getTime() - item.occurredAt!.getTime()) / 3_600_000);
          return {
            line,
            cases: lineCases.length,
            resolved: lineCases.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED").length,
            mttrHours: hours.length ? round(mean(hours)) : null,
            repeatCases: lineCases.filter((item) => repeatFailures.some((repeat) => repeat.id === item.id)).length,
          };
        })
        .filter((item) => item.cases > 0)
        .sort((a, b) => b.cases - a.cases);

      const monthlyMaintenance = months.map((month) => {
        const monthCases = cases.filter((item) => monthKey(item.occurredAt ?? item.createdAt) === month);
        return {
          month,
          cases: monthCases.length,
          resolved: monthCases.filter((item) => item.status === "RESOLVED" || item.status === "CLOSED").length,
        };
      });

      const failureRecords = [...cases]
        .sort((a, b) => (b.occurredAt ?? b.createdAt).getTime() - (a.occurredAt ?? a.createdAt).getTime())
        .slice(0, 25)
        .map((item) => {
          const linked = item.diagnosticId ? diagnosticById.get(item.diagnosticId) : undefined;
          const nearest = linked ?? completed
            .filter((prediction) => prediction.machineId === item.machineId && prediction.createdAt.getTime() <= (item.occurredAt ?? item.createdAt).getTime())
            .at(-1);
          const machine = allMachineById.get(item.machineId);
          return {
            caseId: item.id,
            machineId: item.machineId,
            machineName: machine?.name ?? "Unknown machine",
            manufacturer: machine?.manufacturer ?? null,
            model: machine?.model ?? null,
            line: machine ? lineOf(machine) : "Unassigned",
            occurredAt: (item.occurredAt ?? item.createdAt).toISOString(),
            status: item.status,
            title: item.title,
            resolution: item.resolution,
            predictedClass: nearest?.faultClass ?? null,
            predictionConfidence: nearest?.confidence ?? null,
            predictionLink: linked ? "linked diagnostic" : nearest ? "nearest earlier prediction" : "no prediction",
          };
        });

      const failureModelMap = new Map<string, { model: string; cases: number; classes: Map<string, number> }>();
      for (const record of failureRecords) {
        const key = record.model ?? "Unknown model";
        const entry = failureModelMap.get(key) ?? { model: key, cases: 0, classes: new Map<string, number>() };
        entry.cases += 1;
        const faultClass = record.predictedClass ?? "unpredicted";
        entry.classes.set(faultClass, (entry.classes.get(faultClass) ?? 0) + 1);
        failureModelMap.set(key, entry);
      }

      const confidenceValues = completed.map((item) => item.confidence).filter((value): value is number => value != null);
      const latestCompleted = completed.at(-1);

      const data = {
        generatedAt: new Date().toISOString(),
        period: { from: from.toISOString(), to: to.toISOString(), days: periodDays },
        previousPeriod,
        filters: {
          machineId: filters.machineId ?? null,
          line: filters.line ?? null,
          criticality: filters.criticality ?? null,
          faultClass: filters.faultClass ?? null,
          options: {
            lines: [...new Set(allMachines.map(lineOf))].sort(),
            machines: allMachines.map((machine) => ({ id: machine.id, name: machine.name, line: lineOf(machine) })),
            faultClasses: [...new Set([...FAULT_CLASSES, ...completed.map(faultClassOf)])],
          },
        },
        overview: {
          machines: {
            total: allMachines.length,
            inScope: machines.length,
            assessed: assessedMachineIds.size,
            withFlag: flaggedMachineIds.size,
            withCase: caseMachineIds.size,
          },
          diagnostics: {
            total: diagnostics.length,
            completed: completed.length,
            flagged: flagged.length,
            healthy: healthy.length,
            flaggedRate: completed.length ? round((flagged.length / completed.length) * 100) : 0,
            machinesWithFlagRate: assessedMachineIds.size ? round((flaggedMachineIds.size / assessedMachineIds.size) * 100) : 0,
          },
          cases: {
            total: cases.length,
            open: cases.filter((item) => item.status === "OPEN").length,
            resolved: resolvedCases,
            mttrHours: resolutionHours.length ? round(mean(resolutionHours)) : null,
            medianResolutionHours: resolutionHours.length ? round(median(resolutionHours)) : null,
          },
          faultDistribution,
          unavailable: [
            { metric: "MTBF", reason: "No operating-hour records are stored, so mean time between failures cannot be computed." },
            { metric: "Overall availability", reason: "No run-time and downtime records exist to compute uptime share." },
            { metric: "Downtime trends", reason: "Downtime duration is not recorded on maintenance cases." },
            { metric: "Maintenance cost trends", reason: "Maintenance cost is not recorded on maintenance cases." },
          ],
        },
        patterns: {
          monthly,
          byMachine,
          byModel,
          byLine,
          recurring,
          correlations: {
            available: false,
            reason: "No seasonal or operating-condition dataset is linked to failures, so no correlation is presented as a finding.",
          },
        },
        risk: {
          method: "Heuristic prioritisation from recent flag rate, repeat flags, criticality, recency and open cases. Not a failure probability and not a remaining-useful-life estimate.",
          items: riskItems,
          earlyWarnings,
          weekly,
          anomaly,
          changePoint,
        },
        model: {
          metricsAvailable: false,
          reason: "No reviewed holdout labels, training manifest or evaluation period are stored, so accuracy, precision, recall, F1, macro-F1, confusion matrix and per-class scores are not reported.",
          driftAvailable: false,
          falseHealthy: {
            available: true,
            windowDays: FALSE_HEALTHY_WINDOW_DAYS,
            healthyPredictions: healthyPredictions.length,
            possibleFalseHealthy: possibleFalseHealthy.length,
            rate: healthyPredictions.length ? round((possibleFalseHealthy.length / healthyPredictions.length) * 100) : 0,
            caveat: "A maintenance case within the window on the same machine is not a confirmed missed fault. Treat this as a review signal only.",
          },
          confidence: {
            available: confidenceValues.length > 0,
            average: confidenceValues.length ? round(mean(confidenceValues), 3) : null,
            buckets: confidenceBuckets(completed),
          },
          versions: [...versionCounts.entries()].map(([version, count]) => ({ version, count })),
          dataset: completed.length
            ? { records: completed.length, firstAt: completed[0]?.createdAt.toISOString(), lastAt: latestCompleted?.createdAt.toISOString() }
            : null,
        },
        features: {
          available: false,
          reason: "Raw signals are not retained after prediction. Stored model output lists feature column names only, with no computed RMS, kurtosis, crest factor or spectrum values.",
          columns: (() => {
            const result = latestCompleted?.result;
            if (result && typeof result === "object" && "featureInformation" in result) {
              const info = (result as { featureInformation?: { columns?: unknown } }).featureInformation;
              if (info && Array.isArray(info.columns)) return info.columns.filter((value): value is string => typeof value === "string");
            }
            return [] as string[];
          })(),
          unavailable: [
            "Time-domain feature trends (RMS, peak, crest factor, kurtosis)",
            "Frequency spectrum and FFT plots",
            "Harmonic amplitude analysis",
            "Feature importance and SHAP values",
          ],
        },
        maintenance: {
          mttrHours: resolutionHours.length ? round(mean(resolutionHours)) : null,
          medianResolutionHours: resolutionHours.length ? round(median(resolutionHours)) : null,
          closedCases: resolvedCases,
          repeatFailures: repeatFailures.length,
          recurrenceWindowDays: RECURRENCE_WINDOW_DAYS,
          monthly: monthlyMaintenance,
          byLine: byLineMaintenance,
          unavailable: [
            { metric: "Preventive vs corrective split", reason: "Maintenance cases do not record a maintenance type." },
            { metric: "Downtime before and after intervention", reason: "Downtime is not recorded per case." },
            { metric: "Cost per asset", reason: "No cost field exists on cases or machines." },
            { metric: "Maintenance effectiveness by department", reason: "Departments are not stored. Grouping uses the machine line or location instead." },
          ],
        },
        failureIntelligence: {
          records: failureRecords,
          byModel: [...failureModelMap.values()].map((entry) => ({
            model: entry.model,
            cases: entry.cases,
            classes: [...entry.classes.entries()].map(([faultClass, count]) => ({ faultClass, count })),
          })),
          caveat: "A predicted class is model output, not a confirmed cause. Only a linked, engineer-reviewed record should be read as a confirmed finding.",
        },
      };

      sendSuccess(res, data);
    }),
  );

  return router;
}
