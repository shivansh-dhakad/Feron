import { ClipboardList, Cpu, FileCheck2, History, LineChart, Search } from "lucide-react";
import { Badge, Card } from "../ui";

const CAPABILITIES = [
  {
    title: "AI fault diagnosis",
    badge: "ML Engine",
    icon: Cpu,
    desc: "Classifies motor and rolling-element bearing fault patterns using vibration, current, and operating telemetry features.",
    spec: "PyTorch + LightGBM inference pipeline",
  },
  {
    title: "Hybrid RAG",
    badge: "Retrieval",
    icon: Search,
    desc: "Combines semantic vector search in Qdrant with BM25 lexical matching to locate exact part numbers, tolerances, and SOP steps.",
    spec: "Sentence Transformers + Qdrant + BM25",
  },
  {
    title: "Historical case retrieval",
    badge: "Memory",
    icon: History,
    desc: "Matches current machine anomalies against resolved plant work orders, bearing replacements, and root-cause summaries.",
    spec: "Organization-scoped case similarity",
  },
  {
    title: "Evidence-backed investigations",
    badge: "Citations",
    icon: FileCheck2,
    desc: "Synthesizes diagnostic findings through LangGraph workflows where technical claims require direct document citations.",
    spec: "LangGraph + untrusted-doc guardrails",
  },
  {
    title: "Maintenance reporting",
    badge: "Reporting",
    icon: ClipboardList,
    desc: "Produces structured inspection checklists, severity indicators, and recommended corrective actions for engineer review.",
    spec: "Human sign-off required before action",
  },
  {
    title: "Machine analytics",
    badge: "Analytics",
    icon: LineChart,
    desc: "Tracks asset fault distributions, investigation turnaround, and condition telemetry trends across plant machinery fleets.",
    spec: "PostgreSQL + Recharts fleet views",
  },
] as const;

export function CapabilitiesSection() {
  return (
    <section id="capabilities" className="landing-section" aria-labelledby="capabilities-heading">
      <div className="container">
        <div className="split-grid split-grid--weighted" style={{ marginBottom: "var(--space-6)", alignItems: "end" }}>
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="section-head__eyebrow">Core Capabilities</span>
            <h2 id="capabilities-heading" className="section-head__title">
              Six integrated capabilities built for reliability engineering
            </h2>
            <p className="section-head__desc">
              Every module is purpose-built for rotating industrial equipment—connecting sensor
              diagnostics directly to verified technical documentation and maintenance execution.
            </p>
          </div>

          <figure className="media-frame" style={{ margin: 0 }}>
            <img
              src="/images/industrial-machinery.webp"
              alt="Automated industrial machinery and heavy robotic assembly line inside a manufacturing plant"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              className="media-frame__img media-frame__img--wide"
            />
            <figcaption className="media-frame__caption">
              <span>TARGET FLEET: CONTINUOUS PRODUCTION MACHINERY</span>
              <span>MOTORS · BEARINGS</span>
            </figcaption>
          </figure>
        </div>

        <ul className="card-grid-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {CAPABILITIES.map(({ title, badge, icon: Icon, desc, spec }) => (
            <li key={title}>
              <Card as="article" className="capability-card">
                <div className="capability-card__body">
                  <div className="capability-card__head">
                    <div className="capability-card__icon">
                      <Icon size={18} aria-hidden="true" />
                    </div>
                    <Badge tone="neutral">{badge}</Badge>
                  </div>
                  <h3 className="capability-card__title">{title}</h3>
                  <p className="capability-card__desc">{desc}</p>
                  <p className="capability-card__spec">{spec}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
