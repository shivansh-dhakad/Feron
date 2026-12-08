import { ClipboardList, Cpu, FileCheck2, History, LineChart, Search } from "lucide-react";
import { AnimatedContent, Badge, Card } from "../ui";

const CAPABILITIES = [
  {
    title: "Vibration fault diagnosis",
    badge: "ML Engine",
    icon: Cpu,
    desc: "Scores a validated vibration trace with operating metadata against the packaged Factory Doctor fault classes.",
    spec: "2,048 samples at 2,048 Hz · LightGBM",
  },
  {
    title: "Hybrid RAG",
    badge: "Retrieval",
    icon: Search,
    desc: "Combines dense Qdrant retrieval with BM25 keyword ranking, then optionally reranks candidates and returns document citations.",
    spec: "Sentence Transformers · Qdrant · BM25",
  },
  {
    title: "Historical case retrieval",
    badge: "Memory",
    icon: History,
    desc: "Surfaces organization-scoped maintenance records using lexical overlap with the investigation question.",
    spec: "Organization-scoped case history",
  },
  {
    title: "Evidence-backed investigations",
    badge: "Citations",
    icon: FileCheck2,
    desc: "Coordinates evidence collection and structured answer validation; insufficient or unsupported findings can abstain.",
    spec: "LangGraph · citation validation · abstention",
  },
  {
    title: "Maintenance reporting",
    badge: "Reporting",
    icon: ClipboardList,
    desc: "Creates organization-scoped report records from available machine, diagnostic, investigation, and case data.",
    spec: "Review remains with qualified personnel",
  },
  {
    title: "Machine analytics",
    badge: "Analytics",
    icon: LineChart,
    desc: "Summarizes live organization records and dependency readiness without substituting sample production statistics.",
    spec: "API-backed dashboard · Recharts",
  },
] as const;

export function CapabilitiesSection() {
  return (
    <section id="capabilities" className="landing-section" aria-labelledby="capabilities-heading">
      <div className="container">
        <div className="section-head" style={{ marginBottom: "var(--space-5)" }}>
          <span className="section-head__eyebrow">Core Capabilities</span>
          <h2 id="capabilities-heading" className="section-head__title">
            Six integrated capabilities built for reliability engineering
          </h2>
          <p className="section-head__desc">
            Every module is purpose-built for rotating industrial equipment—connecting sensor
            diagnostics directly to verified technical documentation and maintenance execution.
          </p>
        </div>

        <AnimatedContent distance={26} stagger={0.06} duration={0.7} threshold={0.05}>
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
        </AnimatedContent>
      </div>
    </section>
  );
}
