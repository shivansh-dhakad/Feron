import {
  AuditLogListResponseSchema,
  OrgMemberListResponseSchema,
  type AuditLogEntry,
  type OrgMember,
} from "@feron/contracts";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { apiGet } from "./api";
import { useReadiness } from "./health";
import {
  CaseSchema,
  DiagnosticSchema,
  DocumentSchema,
  InvestigationSchema,
  MachineSchema,
  getData,
  type Diagnostic,
  type KnowledgeDocument,
  type Machine,
  type MaintenanceCase,
} from "./workspace";

/* ------------------------------------------------------------------ *
 * Admin workspace data
 * ------------------------------------------------------------------ */

const MachineListSchema = z.object({ items: z.array(MachineSchema), total: z.number().optional() });
const DocumentListSchema = z.object({ items: z.array(DocumentSchema), total: z.number().optional() });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const InvestigationListSchema = z.object({ items: z.array(InvestigationSchema), total: z.number().optional() });
const CaseListSchema = z.array(CaseSchema);

const CacheSchema = z
  .object({
    available: z.boolean(),
    source: z.string().optional(),
    hasMeasurements: z.boolean().optional(),
    range: z.string().optional(),
    collectedAt: z.string().optional(),
    totals: z
      .object({
        hits: z.number(),
        misses: z.number(),
        errors: z.number(),
        evictions: z.number(),
        hitRate: z.number(),
        missRate: z.number(),
        requestVolume: z.number(),
        averageCacheLatencyMs: z.number(),
        avoidedProviderCalls: z.number(),
      })
      .optional(),
  })
  .passthrough();

export type CacheSnapshot = z.infer<typeof CacheSchema>;

export function useAdminWorkspace() {
  const { activeOrganization, hasPermission } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const canViewAudit = hasPermission("settings:view_audit");

  const machines = useQuery({
    queryKey: ["workspace", "machines", orgId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnostics = useQuery({
    queryKey: ["workspace", "diagnostics", orgId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const investigations = useQuery({
    queryKey: ["workspace", "investigations", orgId],
    queryFn: ({ signal }) => getData("/investigations?page=1&pageSize=100", InvestigationListSchema, signal),
  });
  const cases = useQuery({
    queryKey: ["workspace", "cases", orgId],
    queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal),
  });
  const documents = useQuery({
    queryKey: ["workspace", "documents", orgId],
    queryFn: ({ signal }) => getData("/documents?page=1&pageSize=100", DocumentListSchema, signal),
  });
  const members = useQuery({
    queryKey: ["org", "members", orgId],
    queryFn: async ({ signal }) => (await apiGet("/org/members", { schema: OrgMemberListResponseSchema, signal })).data.members,
    enabled: Boolean(orgId),
  });
  const audit = useQuery({
    queryKey: ["org", "audit-logs", orgId],
    queryFn: async ({ signal }) => (await apiGet("/org/audit-logs", { schema: AuditLogListResponseSchema, signal })).data.logs,
    enabled: Boolean(orgId) && canViewAudit,
  });
  const cache = useQuery({
    queryKey: ["admin", "cache", orgId],
    queryFn: ({ signal }) => getData("/analytics/cache?range=24h", CacheSchema, signal),
    enabled: Boolean(orgId),
  });
  const readiness = useReadiness();

  const isPending =
    machines.isPending || diagnostics.isPending || cases.isPending || investigations.isPending || documents.isPending;
  const hasError = machines.isError || diagnostics.isError || cases.isError || investigations.isError || documents.isError;

  const refresh = () =>
    void Promise.all([
      machines.refetch(),
      diagnostics.refetch(),
      investigations.refetch(),
      cases.refetch(),
      documents.refetch(),
      members.refetch(),
      audit.refetch(),
      cache.refetch(),
      readiness.refetch(),
    ]);

  return {
    orgId,
    canViewAudit,
    machines,
    diagnostics,
    investigations,
    cases,
    documents,
    members,
    audit,
    cache,
    readiness,
    isPending,
    hasError,
    refresh,
  };
}

/* ------------------------------------------------------------------ *
 * Formats
 * ------------------------------------------------------------------ */

const DAY_MS = 86_400_000;
export const WINDOW_DAYS = 90;
export const OVERDUE_DAYS = 7;

export function formatDate(value?: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleDateString();
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}

export function pretty(value: string): string {
  return value.replaceAll("_", " ").toLowerCase();
}

export function formatHours(value: number | null): string {
  if (value === null) return "—";
  if (value >= 100) return `${value.toFixed(0)} h`;
  if (value >= 10) return `${value.toFixed(1)} h`;
  return `${value.toFixed(2)} h`;
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

/* ------------------------------------------------------------------ *
 * Asset register metadata
 * ------------------------------------------------------------------ */

export const LIFECYCLE_STATUSES = ["IN_SERVICE", "STANDBY", "UNDER_REPAIR", "DECOMMISSIONED"] as const;
export type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];

export interface AssetProfile {
  department: string;
  productionLine: string;
  ratedPowerKw: string;
  rpm: string;
  installedAt: string;
  lifecycle: LifecycleStatus;
  ownerUserId: string;
}

export const EMPTY_ASSET_PROFILE: AssetProfile = {
  department: "",
  productionLine: "",
  ratedPowerKw: "",
  rpm: "",
  installedAt: "",
  lifecycle: "IN_SERVICE",
  ownerUserId: "",
};

function recordOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textOf(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function lifecycleOf(value: string): LifecycleStatus {
  return LIFECYCLE_STATUSES.find((item) => item === value) ?? "IN_SERVICE";
}

/** Administrators maintain department, line, nameplate and ownership fields in the asset record metadata. */
export function assetProfile(machine: Machine): AssetProfile {
  const metadata = recordOf(machine.metadata);
  return {
    department: textOf(metadata, "department"),
    productionLine: textOf(metadata, "productionLine"),
    ratedPowerKw: textOf(metadata, "ratedPowerKw"),
    rpm: textOf(metadata, "rpm"),
    installedAt: textOf(metadata, "installedAt"),
    lifecycle: lifecycleOf(textOf(metadata, "lifecycleStatus")),
    ownerUserId: textOf(metadata, "ownerUserId"),
  };
}

export function profileToMetadata(profile: AssetProfile, existing?: unknown): Record<string, unknown> {
  const metadata = { ...recordOf(existing) };
  const setText = (key: string, value: string) => {
    const trimmed = value.trim();
    if (trimmed) metadata[key] = trimmed;
    else delete metadata[key];
  };
  setText("department", profile.department);
  setText("productionLine", profile.productionLine);
  setText("installedAt", profile.installedAt);
  const numeric = (key: string, raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() && Number.isFinite(parsed) && parsed > 0) metadata[key] = parsed;
    else delete metadata[key];
  };
  numeric("ratedPowerKw", profile.ratedPowerKw);
  numeric("rpm", profile.rpm);
  metadata["lifecycleStatus"] = profile.lifecycle;
  setText("ownerUserId", profile.ownerUserId);
  return metadata;
}

/** Grouping used for machine health by production line. Falls back to department, then recorded location. */
export function areaOf(machine: Machine): string {
  const profile = assetProfile(machine);
  return profile.productionLine || profile.department || machine.location || "Unassigned area";
}

/* ------------------------------------------------------------------ *
 * Asset health
 * ------------------------------------------------------------------ */

export type AssetHealth = "healthy" | "attention" | "not_assessed";

export interface HealthEntry {
  health: AssetHealth;
  diagnostic: Diagnostic;
}

/** Latest completed diagnostic per machine. Diagnostics arrive newest first, but sort defensively. */
export function healthIndex(diagnostics: Diagnostic[]): Map<string, HealthEntry> {
  const index = new Map<string, HealthEntry>();
  for (const diagnostic of diagnostics) {
    if (diagnostic.status !== "COMPLETED") continue;
    const current = index.get(diagnostic.machineId);
    if (current && (current.diagnostic.createdAt ?? "") >= (diagnostic.createdAt ?? "")) continue;
    index.set(diagnostic.machineId, {
      health: diagnostic.faultClass === "healthy" ? "healthy" : "attention",
      diagnostic,
    });
  }
  return index;
}

export function healthOf(machineId: string, index: Map<string, HealthEntry>): AssetHealth {
  return index.get(machineId)?.health ?? "not_assessed";
}

export interface AreaHealthRow {
  area: string;
  total: number;
  healthy: number;
  attention: number;
  notAssessed: number;
}

export function areaHealthRows(machines: Machine[], index: Map<string, HealthEntry>): AreaHealthRow[] {
  const rows = new Map<string, AreaHealthRow>();
  for (const machine of machines) {
    if (machine.archivedAt) continue;
    const area = areaOf(machine);
    const row = rows.get(area) ?? { area, total: 0, healthy: 0, attention: 0, notAssessed: 0 };
    row.total += 1;
    const health = healthOf(machine.id, index);
    if (health === "healthy") row.healthy += 1;
    else if (health === "attention") row.attention += 1;
    else row.notAssessed += 1;
    rows.set(area, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.area.localeCompare(b.area));
}

/* ------------------------------------------------------------------ *
 * Downtime and plant metrics
 * ------------------------------------------------------------------ */

export interface DowntimeRecord {
  caseId: string;
  machineId: string;
  startedAt: number;
  hours: number;
  open: boolean;
}

export function downtimeRecords(cases: MaintenanceCase[], now = Date.now()): DowntimeRecord[] {
  const records: DowntimeRecord[] = [];
  for (const item of cases) {
    if (!item.occurredAt) continue;
    const startedAt = new Date(item.occurredAt).getTime();
    if (!Number.isFinite(startedAt)) continue;
    const resolved = item.resolvedAt ? new Date(item.resolvedAt).getTime() : null;
    const endedAt = resolved !== null && Number.isFinite(resolved) ? resolved : item.status === "OPEN" ? now : startedAt;
    const hours = Math.max(0, (endedAt - startedAt) / 3_600_000);
    records.push({ caseId: item.id, machineId: item.machineId, startedAt, hours, open: item.status === "OPEN" });
  }
  return records;
}

export interface PlantMetrics {
  total: number;
  healthy: number;
  attention: number;
  notAssessed: number;
  openOrders: number;
  overdueOrders: number;
  closedOrders: number;
  incidents: number;
  downtimeHours: number;
  availabilityPct: number | null;
  mttrHours: number | null;
  mtbfHours: number | null;
}

export function plantMetrics(
  machines: Machine[],
  diagnostics: Diagnostic[],
  cases: MaintenanceCase[],
  now = Date.now(),
): PlantMetrics {
  const index = healthIndex(diagnostics);
  const active = machines.filter((machine) => !machine.archivedAt);
  let healthy = 0;
  let attention = 0;
  let notAssessed = 0;
  for (const machine of active) {
    const health = healthOf(machine.id, index);
    if (health === "healthy") healthy += 1;
    else if (health === "attention") attention += 1;
    else notAssessed += 1;
  }

  const openOrders = cases.filter((item) => item.status === "OPEN");
  const overdueOrders = openOrders.filter((item) => {
    const openedAt = item.occurredAt ?? item.createdAt;
    if (!openedAt) return false;
    const age = now - new Date(openedAt).getTime();
    return Number.isFinite(age) && age > OVERDUE_DAYS * DAY_MS;
  });
  const closedOrders = cases.length - openOrders.length;

  const records = downtimeRecords(cases, now);
  const downtimeHours = records.reduce((sum, record) => sum + record.hours, 0);
  const capacityHours = active.length * WINDOW_DAYS * 24;
  const availabilityPct =
    capacityHours > 0 ? Math.max(0, Math.min(100, ((capacityHours - downtimeHours) / capacityHours) * 100)) : null;

  const repaired = cases.filter((item) => item.status !== "OPEN" && item.occurredAt && item.resolvedAt);
  const mttrHours = repaired.length
    ? repaired.reduce((sum, item) => {
        const started = new Date(item.occurredAt ?? "").getTime();
        const ended = new Date(item.resolvedAt ?? "").getTime();
        return Number.isFinite(started) && Number.isFinite(ended) ? sum + Math.max(0, ended - started) / 3_600_000 : sum;
      }, 0) / repaired.length
    : null;

  const failures = cases.length;
  const mtbfHours =
    failures > 0 && capacityHours > 0 ? Math.max(0, capacityHours - downtimeHours) / failures : null;

  return {
    total: active.length,
    healthy,
    attention,
    notAssessed,
    openOrders: openOrders.length,
    overdueOrders: overdueOrders.length,
    closedOrders,
    incidents: cases.length,
    downtimeHours,
    availabilityPct,
    mttrHours,
    mtbfHours,
  };
}

export function downtimeTrend(
  cases: MaintenanceCase[],
  weeks = 8,
  now = Date.now(),
): { label: string; hours: number }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset - (weeks - 1) * 7);

  const buckets = Array.from({ length: weeks }, (_, index) => {
    const bucketStart = new Date(start.getTime() + index * 7 * DAY_MS);
    return {
      label: bucketStart.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      start: bucketStart.getTime(),
      hours: 0,
    };
  });

  for (const record of downtimeRecords(cases, now)) {
    const offset = Math.floor((record.startedAt - start.getTime()) / (7 * DAY_MS));
    const bucket = buckets[offset];
    if (bucket) bucket.hours += record.hours;
  }
  return buckets.map((bucket) => ({ label: bucket.label, hours: Math.round(bucket.hours * 10) / 10 }));
}

/* ------------------------------------------------------------------ *
 * Work orders
 * ------------------------------------------------------------------ */

export interface WorkOrderRow {
  id: string;
  title: string;
  machineId: string;
  machineName: string;
  status: string;
  openedAt: string | null;
  ageDays: number;
  overdue: boolean;
  corrective: boolean;
  priority: "High" | "Normal";
  ownerUserId: string;
  ownerName: string;
  resolution: string | null;
}

export function workOrderRows(
  machines: Machine[],
  cases: MaintenanceCase[],
  diagnostics: Diagnostic[],
  ownerName: (userId: string) => string,
  now = Date.now(),
): WorkOrderRow[] {
  const machineById = new Map(machines.map((machine) => [machine.id, machine]));
  const index = healthIndex(diagnostics);
  return cases.map((item) => {
    const machine = machineById.get(item.machineId);
    const openedAt = item.occurredAt ?? item.createdAt ?? null;
    const opened = openedAt ? new Date(openedAt).getTime() : Number.NaN;
    const ageDays = Number.isFinite(opened) ? Math.max(0, (now - opened) / DAY_MS) : 0;
    const overdue = item.status === "OPEN" && ageDays > OVERDUE_DAYS;
    const ownerUserId = machine ? assetProfile(machine).ownerUserId : "";
    const flagged = machine ? healthOf(machine.id, index) === "attention" : false;
    return {
      id: item.id,
      title: item.title,
      machineId: item.machineId,
      machineName: machine?.name ?? "Unknown asset",
      status: item.status,
      openedAt,
      ageDays,
      overdue,
      corrective: Boolean(item.diagnosticId),
      priority: flagged || overdue ? "High" : "Normal",
      ownerUserId,
      ownerName: ownerUserId ? ownerName(ownerUserId) : "Unassigned",
      resolution: item.resolution ?? null,
    };
  });
}

/* ------------------------------------------------------------------ *
 * Team
 * ------------------------------------------------------------------ */

export interface TeamRow {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: string;
  verified: boolean;
  joinedAt: string;
  lastLoginAt: string | null;
  signIns: number;
  assets: number;
  openOrders: number;
}

export function teamRows(
  members: OrgMember[],
  machines: Machine[],
  cases: MaintenanceCase[],
  logs: AuditLogEntry[],
): TeamRow[] {
  const machineById = new Map(machines.map((machine) => [machine.id, machine]));
  const openByOwner = new Map<string, number>();
  for (const item of cases) {
    if (item.status !== "OPEN") continue;
    const machine = machineById.get(item.machineId);
    const owner = machine ? assetProfile(machine).ownerUserId : "";
    if (owner) openByOwner.set(owner, (openByOwner.get(owner) ?? 0) + 1);
  }

  return members.map((member) => {
    const signIns = logs.filter(
      (log) => log.userId === member.userId && (log.action === "auth.login" || log.action === "auth.demo_login") && log.outcome === "success",
    );
    const lastLoginAt = signIns.reduce<string | null>((latest, log) => (latest === null || log.createdAt > latest ? log.createdAt : latest), null);
    return {
      membershipId: member.membershipId,
      userId: member.userId,
      fullName: member.fullName,
      email: member.email,
      role: member.role,
      verified: member.emailVerified,
      joinedAt: member.createdAt,
      lastLoginAt,
      signIns: signIns.length,
      assets: machines.filter((machine) => !machine.archivedAt && assetProfile(machine).ownerUserId === member.userId).length,
      openOrders: openByOwner.get(member.userId) ?? 0,
    };
  });
}

/* ------------------------------------------------------------------ *
 * Activity timeline
 * ------------------------------------------------------------------ */

export type TimelineKind = "diagnostic" | "incident" | "repair" | "investigation" | "document";

export interface TimelineItem {
  id: string;
  at: string;
  kind: TimelineKind;
  title: string;
  detail: string;
}

export function activityTimeline(
  input: {
    diagnostics: Diagnostic[];
    cases: MaintenanceCase[];
    investigations: z.infer<typeof InvestigationSchema>[];
    documents: KnowledgeDocument[];
    machines: Machine[];
  },
  days = 14,
  now = Date.now(),
): TimelineItem[] {
  const since = now - days * DAY_MS;
  const machineById = new Map(input.machines.map((machine) => [machine.id, machine]));
  const items: TimelineItem[] = [];

  for (const diagnostic of input.diagnostics) {
    if (!diagnostic.createdAt) continue;
    items.push({
      id: `diag-${diagnostic.id}`,
      at: diagnostic.createdAt,
      kind: "diagnostic",
      title: `Diagnostic · ${diagnostic.faultClass ? pretty(diagnostic.faultClass) : diagnostic.status}`,
      detail: machineById.get(diagnostic.machineId)?.name ?? "Unknown asset",
    });
  }
  for (const item of input.cases) {
    const openedAt = item.occurredAt ?? item.createdAt;
    if (openedAt) {
      items.push({
        id: `case-${item.id}`,
        at: openedAt,
        kind: "incident",
        title: `Work order opened · ${item.title}`,
        detail: machineById.get(item.machineId)?.name ?? "Unknown asset",
      });
    }
    if (item.resolvedAt) {
      items.push({
        id: `case-done-${item.id}`,
        at: item.resolvedAt,
        kind: "repair",
        title: `Work order ${item.status === "CLOSED" ? "closed" : "resolved"} · ${item.title}`,
        detail: machineById.get(item.machineId)?.name ?? "Unknown asset",
      });
    }
  }
  for (const investigation of input.investigations) {
    if (!investigation.updatedAt) continue;
    items.push({
      id: `inv-${investigation.id}`,
      at: investigation.updatedAt,
      kind: "investigation",
      title: `Investigation · ${pretty(investigation.status)}`,
      detail: investigation.title,
    });
  }
  for (const document of input.documents) {
    if (!document.createdAt) continue;
    items.push({
      id: `doc-${document.id}`,
      at: document.createdAt,
      kind: "document",
      title: `Document ${pretty(document.ingestionStatus)} · ${document.title}`,
      detail: document.documentType,
    });
  }

  return items
    .filter((item) => {
      const time = new Date(item.at).getTime();
      return Number.isFinite(time) && time >= since;
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 14);
}

/* ------------------------------------------------------------------ *
 * ML model deployment (derived from completed diagnostic results)
 * ------------------------------------------------------------------ */

export interface ModelStats {
  runs: number;
  completed: number;
  failed: number;
  versions: { version: string; count: number }[];
  averageLatencyMs: number | null;
  latestFault: string | null;
  latestRunAt: string | null;
}

export function modelStats(diagnostics: Diagnostic[]): ModelStats {
  let completed = 0;
  let failed = 0;
  const versions = new Map<string, number>();
  let latencyTotal = 0;
  let latencySamples = 0;
  let latest: Diagnostic | null = null;

  for (const diagnostic of diagnostics) {
    if (diagnostic.status === "COMPLETED") completed += 1;
    if (diagnostic.status === "FAILED") failed += 1;
    const result = recordOf(diagnostic.result);
    const version = textOf(result, "modelVersion");
    if (version) versions.set(version, (versions.get(version) ?? 0) + 1);
    const latency = result["processingTimeMs"];
    if (typeof latency === "number" && Number.isFinite(latency)) {
      latencyTotal += latency;
      latencySamples += 1;
    }
    if (diagnostic.createdAt && (!latest?.createdAt || diagnostic.createdAt > latest.createdAt)) latest = diagnostic;
  }

  return {
    runs: diagnostics.length,
    completed,
    failed,
    versions: [...versions.entries()]
      .map(([version, count]) => ({ version, count }))
      .sort((a, b) => b.count - a.count),
    averageLatencyMs: latencySamples ? latencyTotal / latencySamples : null,
    latestFault: latest?.faultClass ?? null,
    latestRunAt: latest?.createdAt ?? null,
  };
}

/* ------------------------------------------------------------------ *
 * CSV export
 * ------------------------------------------------------------------ */

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]): void {
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const body = rows.map((row) => row.map(escape).join(",")).join("\r\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "feron-report"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
