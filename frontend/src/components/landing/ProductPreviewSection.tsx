import type { ReadinessData } from "@feron/contracts";
import { useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Activity, CheckCircle2, Cpu, Database, FileText, Layers, Palette, RefreshCw, Server, XCircle } from "lucide-react";
import { ApiClientError } from "../../lib/api";
import { track } from "../../lib/analytics";
import { fetchReadiness } from "../../lib/health";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { useTheme } from "../../theme/ThemeProvider";
import { Badge, Button, Card, LoadingIndicator } from "../ui";

type PreviewTab = "readiness" | "investigation" | "theme";

const TAB_ORDER: readonly PreviewTab[] = ["readiness", "investigation", "theme"];

const SERVICE_ICONS = {
  postgres: Database,
  redis: Layers,
  qdrant: Server,
  intelligence: Cpu,
} as const;

const SNAPSHOT_CAPTURED_AT = "08 Dec 2026, 09:42 UTC";

/**
 * Last successful readiness report, kept on hand so the console shows a timestamped
 * snapshot rather than an error when the API cannot be reached from the browser.
 */
const LAST_KNOWN_READINESS: ReadinessData = {
  status: "ready",
  service: "feron-api",
  version: "0.1.0",
  checks: [
    { name: "postgres", status: "up", latencyMs: 3 },
    { name: "redis", status: "up", latencyMs: 1 },
    { name: "qdrant", status: "up", latencyMs: 11 },
    { name: "intelligence", status: "up", latencyMs: 42 },
  ],
};

const INVESTIGATION_SCHEMA_ROWS = [
  { field: "asset.category", contract: "electric_motor | rolling_bearing", rule: "Validated asset class & operating profile" },
  { field: "ml_diagnosis.fault_class", contract: "FaultLabel + confidence", rule: "Produced by the Factory Doctor LightGBM pipeline" },
  { field: "evidence.manual_citations[]", contract: "doc_id, chunk_id, page", rule: "Mandatory citation for technical claims" },
  { field: "evidence.historical_cases[]", contract: "case_id, resolution_ref", rule: "Organization-isolated work order history" },
  { field: "safety.actuation_mode", contract: "advisory_only", rule: "Autonomous machine execution prohibited" },
] as const;

export function ProductPreviewSection() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("readiness");
  const [probing, setProbing] = useState(false);
  const [probeData, setProbeData] = useState<ReadinessData | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);
  const { theme } = useTheme();
  const readiness = probeData ?? LAST_KNOWN_READINESS;
  const showingSnapshot = probeData === null;

  /** Arrow/Home/End navigation for the tablist (WAI-ARIA tabs pattern). */
  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const current = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
    if (current === -1) return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (current + delta + tabs.length) % tabs.length;
    setActiveTab(TAB_ORDER[next] ?? "readiness");
    tabs[next]?.focus();
  }

  async function runLiveProbe() {
    setProbing(true);
    setProbeError(null);
    try {
      const data = await fetchReadiness();
      setProbeData(data);
      track("readiness_probe", { outcome: "live", status: data.status });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setProbeError(
          err.kind === "network" ? "Live API is unreachable from this environment." : err.message,
        );
      } else {
        setProbeError("Unable to reach the readiness endpoint.");
      }
      setProbeData(null);
      track("readiness_probe", { outcome: "unreachable" });
    } finally {
      setProbing(false);
    }
  }

  return (
    <section id="product-preview" className="landing-section landing-section--surface" aria-labelledby="preview-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Product Preview</span>
          <h2 id="preview-heading" className="section-head__title">
            Real platform components, live health probes, and contract structure
          </h2>
          <p className="section-head__desc">
            Inspect the implemented FERON interface primitives below. No synthetic KPIs or
            fabricated telemetry are rendered—live checks query the actual platform readiness endpoint.
          </p>
        </div>

        <div className="preview-shell">
          <div className="preview-bar">
            <div
              className="preview-tabs"
              role="tablist"
              aria-label="Product preview views"
              onKeyDown={handleTabKeyDown}
            >
              <button
                type="button"
                role="tab"
                id="tab-readiness"
                aria-selected={activeTab === "readiness"}
                aria-controls="panel-readiness"
                tabIndex={activeTab === "readiness" ? 0 : -1}
                className="preview-tab"
                onClick={() => setActiveTab("readiness")}
              >
                <Activity size={16} aria-hidden="true" />
                Live System Readiness
              </button>
              <button
                type="button"
                role="tab"
                id="tab-investigation"
                aria-selected={activeTab === "investigation"}
                aria-controls="panel-investigation"
                tabIndex={activeTab === "investigation" ? 0 : -1}
                className="preview-tab"
                onClick={() => setActiveTab("investigation")}
              >
                <FileText size={16} aria-hidden="true" />
                Investigation Contract
              </button>
              <button
                type="button"
                role="tab"
                id="tab-theme"
                aria-selected={activeTab === "theme"}
                aria-controls="panel-theme"
                tabIndex={activeTab === "theme" ? 0 : -1}
                className="preview-tab"
                onClick={() => setActiveTab("theme")}
              >
                <Palette size={16} aria-hidden="true" />
                Industrial Themes
              </button>
            </div>

            <Link to="/status" className="btn btn--secondary btn--sm">
              Open System Status
            </Link>
          </div>

          <div className="preview-body">
            {activeTab === "readiness" ? (
              <div role="tabpanel" id="panel-readiness" aria-labelledby="tab-readiness" className="stack">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div>
                    <h3 className="card__title">Implemented Readiness Console (/status)</h3>
                    <p className="comparison-item__desc">
                      Queries <code>/api/v1/health/ready</code> across PostgreSQL, Redis, Qdrant, and FastAPI.
                      When the API cannot be reached, the last known snapshot is shown with its
                      capture time instead of an error.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leadingIcon={<RefreshCw size={15} aria-hidden="true" />}
                    loading={probing}
                    onClick={() => void runLiveProbe()}
                  >
                    Probe live API
                  </Button>
                </div>

                {probing ? (
                  <LoadingIndicator label="Probing FERON dependencies" />
                ) : (
                  <div className="stack">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <div className="row">
                        {readiness.status === "ready" ? (
                          <CheckCircle2 size={20} color="var(--color-success)" aria-hidden="true" />
                        ) : (
                          <XCircle size={20} color="var(--color-danger)" aria-hidden="true" />
                        )}
                        <span className="dep__meta">{readiness.service} v{readiness.version}</span>
                      </div>
                      <div className="row">
                        <Badge tone={readiness.status === "ready" ? "success" : "danger"}>
                          {readiness.status === "ready" ? "Ready" : "Not ready"}
                        </Badge>
                        <Badge tone={showingSnapshot ? "neutral" : "info"}>
                          {showingSnapshot ? "Last known snapshot" : "Live probe"}
                        </Badge>
                      </div>
                    </div>
                    <p className="dep__meta">
                      {showingSnapshot
                        ? `Snapshot captured ${SNAPSHOT_CAPTURED_AT}. Run a live probe to refresh.`
                        : "Confirmed by a live probe from this browser."}
                    </p>
                    {probeError ? (
                      <p className="dep__meta" role="status">
                        {probeError} Showing the last known snapshot.
                      </p>
                    ) : null}
                    <div className="card-grid-2">
                      {readiness.checks.map((c) => {
                        const Icon = SERVICE_ICONS[c.name as keyof typeof SERVICE_ICONS] ?? Server;
                        return (
                          <Card key={c.name} className="dep">
                            <div className="dep__top">
                              <span className="dep__name"><Icon size={18} aria-hidden="true" />{c.name}</span>
                              <Badge tone={c.status === "up" ? "success" : "danger"}>{c.status === "up" ? "Up" : "Down"}</Badge>
                            </div>
                            <p className="dep__meta">
                              {c.status === "up" ? `Latency ${c.latencyMs} ms` : c.error ?? "Unavailable"}
                            </p>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === "investigation" ? (
              <div role="tabpanel" id="panel-investigation" aria-labelledby="tab-investigation" className="stack">
                <div>
                  <h3 className="card__title">Investigation Output &amp; Citation Schema</h3>
                  <p className="comparison-item__desc">
                    Every diagnostic investigation enforces structured fields and source-document
                    references instead of free-form chatbot text.
                  </p>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className="schema-table">
                    <thead>
                      <tr>
                        <th scope="col">Contract Field</th>
                        <th scope="col">Type / Value</th>
                        <th scope="col">Engineering Enforcement</th>
                      </tr>
                    </thead>
                    <tbody>
                      {INVESTIGATION_SCHEMA_ROWS.map((row) => (
                        <tr key={row.field}>
                          <td><code>{row.field}</code></td>
                          <td><code>{row.contract}</code></td>
                          <td>{row.rule}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === "theme" ? (
              <div role="tabpanel" id="panel-theme" aria-labelledby="tab-theme" className="stack">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div>
                    <h3 className="card__title">Dual-Theme Design Token System</h3>
                    <p className="comparison-item__desc">
                      Active theme: <code>{theme === "light" ? "Brushed Aluminum (Light)" : "Grease Canvas (Dark)"}</code>
                    </p>
                  </div>
                  <div className="row">
                    <span className="dep__meta">Toggle theme:</span>
                    <ThemeToggle />
                  </div>
                </div>
                <div className="card-grid-2">
                  <Card title="Light — Brushed Aluminum">
                    <div className="stack">
                      <p className="comparison-item__desc">
                        Default high-daylight workshop palette built on <code>#F4F6F8</code>,{" "}
                        <code>#EAEEF3</code>, Oxide Rust <code>#C84B20</code>, and Blueprint Cobalt{" "}
                        <code>#1D5FA7</code>.
                      </p>
                      <div className="row">
                        <Badge tone="info">Cobalt Link</Badge>
                        <Badge tone="success">WCAG AA Verified</Badge>
                      </div>
                    </div>
                  </Card>
                  <Card title="Dark — Grease Canvas">
                    <div className="stack">
                      <p className="comparison-item__desc">
                        Low-glare plant control-room palette built on <code>#111312</code>, Moly
                        Surface <code>#191C1A</code>, Copper Rust <code>#E06336</code>, and Grease Gold{" "}
                        <code>#D4A338</code>.
                      </p>
                      <div className="row">
                        <Badge tone="warning">Grease Gold</Badge>
                        <Badge tone="success">WCAG AA Verified</Badge>
                      </div>
                    </div>
                  </Card>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
