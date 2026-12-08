import { Link } from "react-router-dom";
import { Activity, ArrowRight, Terminal } from "lucide-react";
import { Card, PageHeader, ResponsiveContainer } from "../components/ui";

const SETUP_STEPS = [
  {
    step: "1. Configure environment",
    cmd: "Copy-Item .env.example .env",
    desc: "Set PostgreSQL, Redis, Qdrant, and LLM provider credentials without hardcoding secrets.",
  },
  {
    step: "2. Configure data services and migrate",
    cmd: "npm run db:deploy",
    desc: "Connect PostgreSQL, Redis/Valkey, and Qdrant using private service URLs, then apply Prisma migrations. This repository does not provision infrastructure.",
  },
  {
    step: "3. Start application & intelligence services",
    cmd: "npm run dev:intelligence  |  npm run dev:api  |  npm run dev:web",
    desc: "Run each command in a separate terminal. Activate ml_service\\.venv in the intelligence terminal first; the launcher checks for a port-5173 conflict.",
  },
  {
    step: "4. Verify live stack readiness",
    cmd: "npm run verify:infra",
    desc: "Confirms every service passes live readiness checks.",
  },
] as const;

export function GetStartedPage() {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer>
        <PageHeader
          eyebrow="Onboarding"
          title="Get Started with MaintIQ"
          description="Configure the local application processes and external data services, or inspect live readiness."
          actions={
            <Link to="/status" className="btn btn--primary">
              <Activity size={16} aria-hidden="true" />
              Open System Status
            </Link>
          }
        />

        <ol className="workflow-list">
          {SETUP_STEPS.map((item) => (
            <li key={item.step} className="workflow-step">
              <span className="workflow-step__num" aria-hidden="true">
                <Terminal size={16} />
              </span>
              <div className="stack" style={{ gap: "var(--space-2)" }}>
                <h2 className="workflow-step__title">{item.step}</h2>
                <p className="workflow-step__desc">{item.desc}</p>
                <pre style={{ margin: 0, padding: "var(--space-2) var(--space-3)", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", overflowX: "auto" }}>
                  <code>{item.cmd}</code>
                </pre>
              </div>
            </li>
          ))}
        </ol>

        <Card style={{ marginTop: "var(--space-5)" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <p className="comparison-item__desc">
              Review full architecture conventions and API envelopes in the documentation portal.
            </p>
            <Link to="/docs" className="btn btn--secondary">
              Read Documentation
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
