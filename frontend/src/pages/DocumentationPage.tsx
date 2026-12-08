import { Link } from "react-router-dom";
import { BookOpen, Cpu, Database, Server, ShieldCheck } from "lucide-react";
import { Badge, Card, PageHeader, ResponsiveContainer } from "../components/ui";

export function DocumentationPage() {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer>
        <PageHeader
          eyebrow="Documentation"
          title="MaintIQ Architecture & Platform Reference"
          description="Technical reference for service boundaries, API contracts, retrieval, model integration, and evaluation limits."
          actions={
            <Link to="/status" className="btn btn--secondary">
              View live system status
            </Link>
          }
        />

        <div className="card-grid-2">
          <Card title="System Topology" headerAction={<Server size={18} aria-hidden="true" />}>
            <div className="stack">
              <p className="comparison-item__desc">
                Requests flow from <code>frontend</code> (React + Vite) through{" "}
                <code>backend</code> (Express + Prisma) to PostgreSQL, Redis, Qdrant, and{" "}
                <code>ml_service</code> (FastAPI).
              </p>
              <p className="comparison-item__desc">
                Shared wire contracts are defined with Zod in <code>shared</code> and mirrored in
                Pydantic models inside <code>ml_service/app/schemas.py</code>.
              </p>
            </div>
          </Card>

          <Card title="API Envelope Convention" headerAction={<BookOpen size={18} aria-hidden="true" />}>
            <div className="stack">
              <p className="comparison-item__desc">
                All JSON endpoints return a consistent envelope containing{" "}
                <code>success</code>, <code>data</code> or <code>error</code>, and{" "}
                <code>meta.requestId</code> + <code>meta.timestamp</code>.
              </p>
              <p className="comparison-item__desc">
                Health probes are exposed at <code>/api/v1/health/live</code> and{" "}
                <code>/api/v1/health/ready</code>.
              </p>
            </div>
          </Card>

          <Card title="Intelligence & ML Stack" headerAction={<Cpu size={18} aria-hidden="true" />}>
            <div className="stack">
              <p className="comparison-item__desc">
                Factory Doctor LightGBM inference, Sentence Transformers and Qdrant dense retrieval,
                BM25 lexical ranking, and LangGraph investigation workflows.
              </p>
              <div>
                <Badge tone="info">Model results require a reviewed holdout</Badge>
              </div>
            </div>
          </Card>

          <Card title="Safety & Isolation Controls" headerAction={<ShieldCheck size={18} aria-hidden="true" />}>
            <div className="stack">
              <p className="comparison-item__desc">
                Retrieved manuals are treated as untrusted input, technical claims require source
                citations, tenant data is isolated by organization, and autonomous physical machine
                execution is prohibited.
              </p>
              <div>
                <Link to="/get-started" className="btn btn--ghost btn--sm" style={{ paddingInline: 0 }}>
                  Read local setup instructions
                </Link>
              </div>
            </div>
          </Card>
        </div>

        <Card title="Repository Reference Documents" headerAction={<Database size={18} aria-hidden="true" />} style={{ marginTop: "var(--space-5)" }}>
          <ul className="comparison-list">
            <li className="comparison-item">
              <div>
                <h3 className="comparison-item__title">Architecture &amp; API Conventions</h3>
                <p className="comparison-item__desc"><code>docs/architecture.md</code> — service boundaries, error codes, and cross-cutting guarantees.</p>
              </div>
            </li>
            <li className="comparison-item">
              <div>
                <h3 className="comparison-item__title">Design System &amp; WCAG Contrast</h3>
                <p className="comparison-item__desc"><code>docs/design-system.md</code> — Brushed Aluminum &amp; Grease Canvas color tokens and contrast checks.</p>
              </div>
            </li>
            <li className="comparison-item">
              <div>
                <h3 className="comparison-item__title">Local Development Setup</h3>
                <p className="comparison-item__desc"><code>docs/setup.md</code> — environment configuration, migrations, external services, and local startup.</p>
              </div>
            </li>
            <li className="comparison-item">
              <div>
                <h3 className="comparison-item__title">RAG &amp; Evaluation</h3>
                <p className="comparison-item__desc"><code>docs/rag-engine.md</code> and <code>docs/evaluation.md</code> — retrieval behavior, cache policy, and reproducible benchmark requirements.</p>
              </div>
            </li>
          </ul>
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
