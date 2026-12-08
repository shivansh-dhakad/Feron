import { Cpu, Database, Layers, Layout, Server } from "lucide-react";
import { AnimatedContent, Badge, Card } from "../ui";

const ARCHITECTURE_LAYERS = [
  {
    layer: "Frontend Application",
    role: "frontend",
    icon: Layout,
    summary: "Type-safe industrial operator workspace with strict design-token theming and accessible navigation.",
    stack: ["React", "TypeScript", "Vite", "React Router", "TanStack Query", "Recharts", "Lucide React"],
  },
  {
    layer: "Application API Gateway",
    role: "backend",
    icon: Server,
    summary: "Modular Express boundary handling request validation, timeouts, bounded retries, RBAC, and tenant isolation.",
    stack: ["Node.js", "TypeScript", "Express", "Prisma", "Zod Contracts"],
  },
  {
    layer: "ML & retrieval service",
    role: "ml_service",
    icon: Cpu,
    summary: "Python service hosting the packaged Factory Doctor LightGBM pipeline, hybrid manual retrieval, and structured investigations.",
    stack: ["Python", "FastAPI", "scikit-learn", "LightGBM", "Sentence Transformers", "BM25", "LangGraph"],
  },
  {
    layer: "Data & Infrastructure",
    role: "infrastructure",
    icon: Database,
    summary: "Relational application records, organization-filtered document vectors, and Redis-backed caches and session services.",
    stack: ["PostgreSQL", "Qdrant", "Redis / Valkey"],
  },
  {
    layer: "LLM Provider Routing",
    role: "Model Layer",
    icon: Layers,
    summary: "Provider adapters selected through deployment configuration; requests require a configured provider and credentials.",
    stack: ["OpenAI", "Gemini", "Ollama"],
  },
] as const;

export function ArchitectureSection() {
  return (
    <section id="architecture" className="landing-section" aria-labelledby="architecture-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Technology Architecture</span>
          <h2 id="architecture-heading" className="section-head__title">
            Separation of concerns across ML, RAG, API, and persistence layers
          </h2>
          <p className="section-head__desc">
            FERON isolates business orchestration, deterministic ML inference, vector indexing,
            and relational state behind strict Zod and Pydantic API contracts.
          </p>
        </div>

        <AnimatedContent distance={26} stagger={0.06} duration={0.7} threshold={0.05}>
        <ul className="card-grid-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {ARCHITECTURE_LAYERS.map(({ layer, role, icon: Icon, summary, stack }) => (
            <li key={layer}>
              <Card as="article" className="arch-layer">
                <div className="capability-card__body">
                  <div className="capability-card__head">
                    <div className="capability-card__icon">
                      <Icon size={18} aria-hidden="true" />
                    </div>
                    <Badge tone="info">{role}</Badge>
                  </div>
                  <h3 className="capability-card__title">{layer}</h3>
                  <p className="capability-card__desc">{summary}</p>
                  <div className="arch-tags" aria-label={`${layer} technologies`}>
                    {stack.map((tech) => (
                      <span key={tech} className="arch-tag">{tech}</span>
                    ))}
                  </div>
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
