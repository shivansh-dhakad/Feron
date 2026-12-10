import type { Diagnostic, Investigation, KnowledgeDocument, Machine, MaintenanceCase } from "./workspace";
import { OVERDUE_DAYS, assetProfile, healthIndex, healthOf } from "./admin";

export const SAMPLE_COUNT = 2048;
export const SAMPLE_RATE_HZ = 2048;
const INSPECTION_DUE_DAYS = 21;
const INSPECTION_OVERDUE_DAYS = 45;
const DAY_MS = 86_400_000;

export interface SignalStats {
  count: number;
  finite: boolean;
  expectedLength: boolean;
  mean: number;
  rms: number;
  peak: number;
  crest: number;
  flat: boolean;
}

export interface SpectrumPoint {
  hz: number;
  magnitude: number;
}

export interface CitedEvidence {
  id: string;
  document: string;
  location: string;
  excerpt: string;
  href: string | null;
  relevance: string;
  basis: "Manual" | "Historical record" | "Model output" | "Other";
}

export interface PriorityItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  badge: string;
  tone: "danger" | "warning" | "info" | "neutral" | "success";
  score: number;
  /** Queue bucket used by the workspace tabs. */
  group: "alert" | "overdue" | "scheduled" | "open";
  machineId?: string;
}

export interface ReportFields {
  machine: string;
  prediction: string;
  confidence: string;
  evidence: string;
  hypotheses: string;
  inspection: string;
  confirmed: string;
  action: string;
  outcome: string;
}

export const INSPECTION_CHECKS = [
  "Confirm the machine is isolated under the site safety procedure before inspection.",
  "Record speed, load and temperature at the time of the inspection.",
  "Inspect the indicated component for wear, lubrication and mounting condition.",
  "Compare the observation with the manufacturer limit in the applicable manual.",
  "Record anything that does not match the model class.",
] as const;

export const ASSISTANT_PROMPTS = [
  "What could cause this vibration pattern?",
  "What inspection should I perform next?",
  "What does the motor manual say about bearing temperature?",
  "Have we experienced a similar failure before?",
  "Compare this failure with previous cases.",
] as const;

export const OUTCOMES = ["Resolved", "Monitoring", "Unresolved"] as const;

export function prettyFault(value: string | null | undefined): string {
  if (!value) return "No class recorded";
  return value.replaceAll("_", " ");
}

export function confidenceLabel(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Not scored";
  return `${(value * 100).toFixed(1)}%`;
}

/** A classifier score is not a probability of failure and not a confirmed diagnosis. */
export const CONFIDENCE_NOTE =
  "Model confidence is the classifier’s score for the winning class. It is not the probability of a mechanical failure and it is not a confirmed diagnosis.";

export function suggestedNextStep(fault: string | null | undefined): string {
  if (!fault || fault === "healthy") {
    return "Continue routine monitoring. A healthy class is a model score, not a certificate that the machine is fit for service.";
  }
  return `Perform an approved ${prettyFault(fault)} inspection and verify the result against operating conditions, vibration trends and manufacturer limits.`;
}

export function parseSignal(text: string): number[] {
  const cells = text.trim().split(/[,\s;]+/).filter(Boolean);
  if (cells.length && /^(value|signal|vibration|sample)$/i.test(cells[0] ?? "")) cells.shift();
  const signal = cells.map((cell) => Number(cell));
  if (signal.some((value) => !Number.isFinite(value))) throw new Error("The file must contain only numeric vibration samples.");
  if (signal.length !== SAMPLE_COUNT) throw new Error(`Expected exactly ${SAMPLE_COUNT.toLocaleString()} samples; found ${signal.length}.`);
  return signal;
}

export function demoSignal(): number[] {
  return Array.from({ length: SAMPLE_COUNT }, (_, i) => {
    const t = i / SAMPLE_COUNT;
    return Math.sin(2 * Math.PI * 24.7 * t) + 0.35 * Math.sin(2 * Math.PI * 49.4 * t) + (Math.random() - 0.5) * 0.15;
  });
}

export function signalStats(signal: number[]): SignalStats {
  const count = signal.length;
  const finite = count > 0 && signal.every((value) => Number.isFinite(value));
  const mean = count ? signal.reduce((sum, value) => sum + value, 0) / count : 0;
  const rms = count ? Math.sqrt(signal.reduce((sum, value) => sum + value * value, 0) / count) : 0;
  const peak = count ? Math.max(...signal.map((value) => Math.abs(value))) : 0;
  const variance = count ? signal.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count : 0;
  return {
    count,
    finite,
    expectedLength: count === SAMPLE_COUNT,
    mean,
    rms,
    peak,
    crest: rms > 0 ? peak / rms : 0,
    flat: variance < 1e-8,
  };
}

export function validationSummary(stats: SignalStats): { ok: boolean; message: string } {
  if (!stats.finite) return { ok: false, message: "The file contains values that are not finite numbers." };
  if (!stats.expectedLength) return { ok: false, message: `The model expects ${SAMPLE_COUNT.toLocaleString()} samples at ${SAMPLE_RATE_HZ.toLocaleString()} Hz.` };
  if (stats.flat) return { ok: false, message: "The signal is flat. A constant trace cannot be classified." };
  return { ok: true, message: `${stats.count.toLocaleString()} samples at ${SAMPLE_RATE_HZ.toLocaleString()} Hz passed length, numeric and variation checks.` };
}

/** Magnitude spectrum for a power-of-two vibration trace. Bins are thinned for the chart. */
export function magnitudeSpectrum(signal: number[], sampleRateHz = SAMPLE_RATE_HZ, maxPoints = 160): SpectrumPoint[] {
  const n = signal.length;
  if (n < 2 || (n & (n - 1)) !== 0) return [];
  const re = signal.slice();
  const im = new Array<number>(n).fill(0);
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const reSwap = re[i]!;
      re[i] = re[j]!;
      re[j] = reSwap;
      const imSwap = im[i]!;
      im[i] = im[j]!;
      im[j] = imSwap;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const idx = i + k + len / 2;
        const uRe = re[i + k]!;
        const uIm = im[i + k]!;
        const vRe = re[idx]! * wRe - im[idx]! * wIm;
        const vIm = re[idx]! * wIm + im[idx]! * wRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[idx] = uRe - vRe;
        im[idx] = uIm - vIm;
        const nextRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextRe;
      }
    }
  }
  const bins = n / 2;
  const step = Math.max(1, Math.floor(bins / maxPoints));
  const points: SpectrumPoint[] = [];
  for (let k = step; k < bins; k += step) {
    points.push({ hz: (k * sampleRateHz) / n, magnitude: Math.hypot(re[k]!, im[k]!) / n });
  }
  return points;
}

function recordOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function textOf(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

export function basisOf(sourceType: string): CitedEvidence["basis"] {
  const value = sourceType.toLowerCase();
  if (value.includes("model") || value.includes("diagnostic") || value.includes("prediction")) return "Model output";
  if (value.includes("case") || value.includes("histor") || value.includes("maintenance") || value.includes("investigation")) return "Historical record";
  if (value.includes("manual") || value.includes("document") || value.includes("sop") || value.includes("procedure") || value.includes("spec")) return "Manual";
  return "Other";
}

export function evidenceFrom(item: {
  evidenceId: string;
  sourceType: string;
  content: string;
  citation: Record<string, unknown>;
}): CitedEvidence {
  const citation = recordOf(item.citation);
  const document = textOf(citation, ["documentTitle", "title", "name"]) ?? item.evidenceId;
  const page = textOf(citation, ["pageNumber", "page"]);
  const section = textOf(citation, ["section", "heading"]);
  const documentId = textOf(citation, ["documentId"]);
  const score = citation["score"];
  const relevance = typeof score === "number" && Number.isFinite(score)
    ? `Retrieval score ${score.toFixed(2)}`
    : "Retrieved for this question";
  const location = [page ? `Page ${page}` : null, section].filter(Boolean).join(" · ") || "Section not indexed";
  return {
    id: item.evidenceId,
    document,
    location,
    excerpt: item.content,
    href: documentId ? `/knowledge?document=${encodeURIComponent(documentId)}` : null,
    relevance,
    basis: basisOf(item.sourceType),
  };
}

function ageDays(iso: string | null | undefined, now: number): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (now - time) / DAY_MS);
}

function checkedAgo(days: number): string {
  if (!Number.isFinite(days)) return "never checked";
  const whole = Math.round(days);
  if (whole < 1) return "checked today";
  return `checked ${whole} ${whole === 1 ? "day" : "days"} ago`;
}

function criticalityOf(machine: Machine | undefined): number {
  const value = machine?.criticality;
  return typeof value === "number" && value >= 1 && value <= 5 ? value : 3;
}

export function workingMachines(machines: Machine[], userId: string | undefined): { machines: Machine[]; assigned: boolean } {
  const active = machines.filter((machine) => !machine.archivedAt);
  const mine = userId ? active.filter((machine) => assetProfile(machine).ownerUserId === userId) : [];
  if (mine.length) return { machines: mine, assigned: true };
  return { machines: active, assigned: false };
}

export function buildPriority(input: {
  machines: Machine[];
  diagnostics: Diagnostic[];
  cases: MaintenanceCase[];
  investigations: Investigation[];
  now?: number;
}): {
  queue: PriorityItem[];
  alerts: PriorityItem[];
  inspections: PriorityItem[];
  overdue: PriorityItem[];
  openOrders: PriorityItem[];
} {
  const now = input.now ?? Date.now();
  const index = healthIndex(input.diagnostics);
  const latest = new Map<string, Diagnostic>();
  for (const diagnostic of input.diagnostics) {
    if (!latest.has(diagnostic.machineId)) latest.set(diagnostic.machineId, diagnostic);
  }
  const machineById = new Map(input.machines.map((machine) => [machine.id, machine]));
  const alerts: PriorityItem[] = [];
  const inspections: PriorityItem[] = [];
  const overdue: PriorityItem[] = [];
  const openOrders: PriorityItem[] = [];

  for (const machine of input.machines) {
    const weight = criticalityOf(machine);
    const diagnostic = latest.get(machine.id);
    const health = healthOf(machine.id, index);
    const days = ageDays(diagnostic?.createdAt, now);
    if (health === "attention" && diagnostic) {
      alerts.push({
        id: `alert-${machine.id}`,
        title: machine.name,
        detail: `${prettyFault(diagnostic.faultClass)} · model confidence ${confidenceLabel(diagnostic.confidence)} · criticality ${weight}/5`,
        href: `/diagnostics?machine=${machine.id}`,
        badge: "Attention",
        tone: "warning",
        score: 80 + weight * 20 + (diagnostic.confidence ?? 0) * 10,
        group: "alert",
        machineId: machine.id,
      });
    }
    if (!diagnostic || days >= INSPECTION_OVERDUE_DAYS) {
      overdue.push({
        id: `inspect-over-${machine.id}`,
        title: machine.name,
        detail: diagnostic ? `Last diagnostic ${Math.floor(days)} days ago · criticality ${weight}/5` : `No diagnostic on record · criticality ${weight}/5`,
        href: `/diagnostics?machine=${machine.id}`,
        badge: "Overdue inspection",
        tone: "danger",
        score: 90 + weight * 15,
        group: "overdue",
        machineId: machine.id,
      });
    } else if (days >= INSPECTION_DUE_DAYS && health !== "attention") {
      inspections.push({
        id: `inspect-${machine.id}`,
        title: machine.name,
        detail: `Last diagnostic ${Math.floor(days)} days ago · criticality ${weight}/5`,
        href: `/diagnostics?machine=${machine.id}`,
        badge: "Inspection due",
        tone: "info",
        score: 30 + weight * 12 + days,
        group: "scheduled",
        machineId: machine.id,
      });
    }
  }

  /* Fill the inspection card with the next machines due, so the card is useful even when nothing is late. */
  if (inspections.length < 5) {
    const listed = new Set([...inspections, ...overdue].map((item) => item.id));
    const soon = input.machines
      .map((machine) => ({ machine, diagnostic: latest.get(machine.id) }))
      .filter(({ machine }) => !listed.has(`inspect-${machine.id}`) && !listed.has(`inspect-over-${machine.id}`))
      .sort((a, b) => ageDays(b.diagnostic?.createdAt, now) - ageDays(a.diagnostic?.createdAt, now));
    for (const { machine, diagnostic } of soon) {
      if (inspections.length >= 5) break;
      const remaining = Math.max(0, Math.ceil(INSPECTION_DUE_DAYS - ageDays(diagnostic?.createdAt, now)));
      inspections.push({
        id: `inspect-soon-${machine.id}`,
        title: machine.name,
        detail: diagnostic
          ? `Next review in ${remaining} ${remaining === 1 ? "day" : "days"} · ${checkedAgo(ageDays(diagnostic.createdAt, now))}`
          : "No diagnostic on record · inspect now",
        href: `/diagnostics?machine=${machine.id}`,
        badge: "Scheduled",
        tone: "neutral",
        score: 10 + criticalityOf(machine) * 5 - remaining,
        group: "scheduled",
        machineId: machine.id,
      });
    }
  }

  for (const item of input.investigations) {
    if (item.status !== "AWAITING_REVIEW") continue;
    const machine = machineById.get(item.machineId);
    const weight = criticalityOf(machine);
    alerts.push({
      id: `inv-${item.id}`,
      title: item.title,
      detail: `${machine?.name ?? "Machine"} · awaiting your review · criticality ${weight}/5`,
      href: "/investigations",
      badge: "Review",
      tone: "info",
      score: 70 + weight * 18,
      group: "alert",
      machineId: item.machineId,
    });
  }

  for (const item of input.cases) {
    if (item.status !== "OPEN") continue;
    const machine = machineById.get(item.machineId);
    if (!machine) continue;
    const weight = criticalityOf(machine);
    const days = ageDays(item.occurredAt ?? item.createdAt, now);
    const late = days > OVERDUE_DAYS;
    const row: PriorityItem = {
      id: `wo-${item.id}`,
      title: item.title,
      detail: `${machine.name} · ${Math.floor(days)} days open · criticality ${weight}/5`,
      href: `/work-orders?order=${item.id}`,
      badge: late ? "Overdue" : "Open",
      tone: late ? "danger" : "warning",
      score: (late ? 100 : 45) + weight * 16 + Math.min(days, 30),
      group: late ? "overdue" : "open",
      machineId: machine.id,
    };
    openOrders.push(row);
    if (late) overdue.push(row);
  }

  const queue = [...alerts, ...overdue, ...openOrders.filter((item) => item.badge !== "Overdue"), ...inspections]
    .sort((a, b) => b.score - a.score)
    .filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index);

  const byScore = (items: PriorityItem[]) => [...items].sort((a, b) => b.score - a.score);
  return {
    queue,
    alerts: byScore(alerts).slice(0, 5),
    inspections: byScore(inspections).slice(0, 5),
    overdue: byScore(overdue).slice(0, 5),
    openOrders: byScore(openOrders).slice(0, 6),
  };
}

export function repeatedFaults(diagnostics: Diagnostic[]): { fault: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const diagnostic of diagnostics) {
    if (!diagnostic.faultClass || diagnostic.faultClass === "healthy" || diagnostic.status !== "COMPLETED") continue;
    counts.set(diagnostic.faultClass, (counts.get(diagnostic.faultClass) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([fault, count]) => ({ fault, count }))
    .filter((item) => item.count > 1)
    .sort((a, b) => b.count - a.count);
}

export function documentMachineId(doc: KnowledgeDocument): string | null {
  const meta = recordOf(doc.metadata);
  return typeof meta["machineId"] === "string" ? meta["machineId"] : null;
}

export function buildReport(fields: ReportFields): ReportFields {
  return fields;
}
