import type { ReadinessData } from "@maintiq/contracts";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, CheckCircle2, Cpu, Database, FileText, Layers, Palette, RefreshCw, Server, XCircle } from "lucide-react";
import { ApiClientError } from "../../lib/api";
import { fetchReadiness } from "../../lib/health";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { useTheme } from "../../theme/ThemeProvider";
import { Badge, Button, Card, LoadingIndicator } from "../ui";

type PreviewTab = "readiness" | "investigation" | "theme";

const SERVICE_ICONS = {
  postgres: Database,
  redis: Layers,
  qdrant: Server,
  intelligence: Cpu,
} as const;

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

  async function runLiveProbe() {
    setProbing(true);
    setProbeError(null);
    try {
      const data = await fetchReadiness();
      setProbeData(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setProbeError(
          err.kind === "network"
            ? "Local API is not running in this environment. Start @maintiq/api or open System Status to inspect live service probes."
            : err.message,
        );
      } else {
        setProbeError("Unable to reach the readiness endpoint.");
      }
      setProbeData(null);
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
            Inspect the implemented MaintIQ interface primitives below. No synthetic KPIs or
            fabricated telemetry are rendered—live checks query the actual platform readiness endpoint.
          </p>
        </div>

        <div className="preview-shell">
          <div className="preview-bar">
            <div className="preview-tabs" role="tablist" aria-label="Product preview views">
              <button
                type="button"
                role="tab"
                id="tab-readiness"
                aria-selected={activeTab === "readiness"}
                aria-controls="panel-readiness"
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
                  <LoadingIndicator label="Probing MaintIQ dependencies" />
                ) : probeData ? (
                  <div className="stack">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <div className="row">
                        {probeData.status === "ready" ? (
                          <CheckCircle2 size={20} color="var(--color-success)" aria-hidden="true" />
                        ) : (
                          <XCircle size={20} color="var(--color-danger)" aria-hidden="true" />
                        )}
                        <span className="dep__meta">{probeData.service} v{probeData.version}</span>
                      </div>
                      <Badge tone={probeData.status === "ready" ? "success" : "danger"}>
                        {probeData.status === "ready" ? "Ready" : "Not ready"}
                      </Badge>
                    </div>
                    <div className="card-grid-2">
                      {probeData.checks.map((c) => {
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
                ) : (
                  <div className="stack">
                    {probeError ? (
                      <div className="comparison-item" role="status">
                        <Server size={18} className="comparison-item__icon" aria-hidden="true" />
                        <p className="comparison-item__desc">{probeError}</p>
                      </div>
                    ) : null}
                    <div className="card-grid-2">
                      {(["postgres", "redis", "qdrant", "intelligence"] as const).map((dep) => {
                        const Icon = SERVICE_ICONS[dep];
                        return (
                          <Card key={dep} className="dep">
                            <div className="dep__top">
                              <span className="dep__name"><Icon size={18} aria-hidden="true" />{dep}</span>
                              <Badge tone="neutral">Standby</Badge>
                            </div>
                            <p className="dep__meta">Click &ldquo;Probe live API&rdquo; or visit /status for live check</p>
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
