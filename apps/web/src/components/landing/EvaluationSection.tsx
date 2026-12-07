import { CheckCircle2, Clock } from "lucide-react";
import { Badge, Card } from "../ui";

const VERIFIED_CHECKS = [
  {
    name: "WCAG AA design-token contrast gate",
    detail: "20 foreground/background token pairs verified across Brushed Aluminum and Grease Canvas themes via check:contrast.",
    status: "Verified in CI",
    tone: "success" as const,
  },
  {
    name: "Strict API & Intelligence contracts",
    detail: "Shared Zod schemas (@maintiq/contracts) mirrored with Pydantic models and validated on request/response envelopes.",
    status: "Verified in CI",
    tone: "success" as const,
  },
  {
    name: "Stack dependency readiness probes",
    detail: "Live /health/live and /health/ready verification across PostgreSQL, Redis, Qdrant, and FastAPI.",
    status: "Active in Phase 1-2",
    tone: "info" as const,
  },
] as const;

const PENDING_BENCHMARKS = [
  {
    name: "Bearing & motor fault classifier benchmarks",
    detail: "Precision, recall, macro-F1, and calibration scores on held-out vibration datasets will be published once ML training phases execute.",
    status: "Pending ML phase",
  },
  {
    name: "Hybrid RAG retrieval & citation faithfulness",
    detail: "Recall@k, MRR, and claim-level citation verification rates will appear after document indexing and evaluation runs are completed.",
    status: "Pending RAG phase",
  },
] as const;

export function EvaluationSection() {
  return (
    <section id="evaluation" className="landing-section" aria-labelledby="evaluation-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Evaluation &amp; Reliability</span>
          <h2 id="evaluation-heading" className="section-head__title">
            Verified engineering gates with zero fabricated metrics
          </h2>
          <p className="section-head__desc">
            MaintIQ reports only verified measurements from executed tests and trained models.
            ML classification and RAG benchmark scores are withheld until those pipelines are trained
            and evaluated on real datasets.
          </p>
        </div>

        <div className="split-grid">
          <Card title="Verified platform checks (current phase)">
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

          <Card title="Upcoming ML & RAG evaluation gates">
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
