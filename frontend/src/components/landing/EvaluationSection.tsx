import { CheckCircle2, Clock } from "lucide-react";
import { Badge, Card } from "../ui";

const VERIFIED_CHECKS = [
  {
    name: "Automated regression suites",
    detail: "Vitest and pytest cover API contracts, authorization boundaries, diagnostic validation, cache behavior, and investigation guardrails.",
    status: "Available",
    tone: "info" as const,
  },
  {
    name: "Redis-backed cache analytics",
    detail: "Dashboard metrics come from Redis activity. Empty or unavailable measurements are not replaced with sample values.",
    status: "Implemented",
    tone: "info" as const,
  },
  {
    name: "Accessible design checks",
    detail: "Shared keyboard-operable controls, mobile navigation, and a local contrast-token check are included; device-level audit remains outstanding.",
    status: "Partial coverage",
    tone: "info" as const,
  },
] as const;

const PENDING_BENCHMARKS = [
  {
    name: "Retrieval and RAG quality",
    detail: "Recall, ranking, faithfulness, relevancy, factuality, and citation scores require reviewed industrial questions, passages, and generated answers.",
    status: "Not measured",
  },
  {
    name: "ML holdout and cache A/B results",
    detail: "Model metrics require a leakage-checked labeled holdout and training manifest; cache comparisons require a reviewed workload and live Redis/Qdrant.",
    status: "Not measured",
  },
] as const;

export function EvaluationSection() {
  return (
    <section id="evaluation" className="landing-section" aria-labelledby="evaluation-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Evaluation &amp; Reliability</span>
          <h2 id="evaluation-heading" className="section-head__title">
            Evaluation methodology and evidence boundaries
          </h2>
          <p className="section-head__desc">
            MaintIQ reports only verified measurements from executed tests and trained models.
            No quality or latency benchmark is published without the required reviewed data,
            provenance, and persisted run output.
          </p>
        </div>

        <div className="split-grid">
          <Card title="Available verification">
            <ul className="comparison-list">
              {VERIFIED_CHECKS.map((item) => (
                <li key={item.name} className="comparison-item">
                  <CheckCircle2 size={18} className="comparison-item__icon comparison-item__icon--accent" aria-hidden="true" />
                  <div style={{ flex: 1 }}>
                    <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--space-1)" }}>
                      <h3 className="comparison-item__title" style={{ marginBottom: 0 }}>{item.name}</h3>
                      <Badge tone={item.tone}>{item.status}</Badge>
                    </div>
                    <p className="comparison-item__desc">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Benchmark status">
            <ul className="comparison-list">
              {PENDING_BENCHMARKS.map((item) => (
                <li key={item.name} className="comparison-item">
                  <Clock size={18} className="comparison-item__icon" aria-hidden="true" />
                  <div style={{ flex: 1 }}>
                    <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--space-1)" }}>
                      <h3 className="comparison-item__title" style={{ marginBottom: 0 }}>{item.name}</h3>
                      <Badge tone="warning">{item.status}</Badge>
                    </div>
                    <p className="comparison-item__desc">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </section>
  );
}
