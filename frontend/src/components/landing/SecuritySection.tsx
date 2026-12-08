import { FileWarning, Lock, ShieldCheck, Users } from "lucide-react";
import { AnimatedContent, Card } from "../ui";

const SECURITY_CONTROLS = [
  {
    title: "Role-based authorization (RBAC)",
    icon: Users,
    desc: "Separates operator, reliability engineer, and administrator privileges across diagnostics, document ingestion, and report approval.",
  },
  {
    title: "Organization-level data isolation",
    icon: Lock,
    desc: "Scopes application records by organization and applies organization filters to vector retrieval and cache keys.",
  },
  {
    title: "Evidence citations & untrusted-input defense",
    icon: FileWarning,
    desc: "Retrieved manuals are untrusted evidence. Narrow injection heuristics and citation checks reduce risk but do not guarantee immunity to prompt injection.",
  },
  {
    title: "AI safety & operational boundaries",
    icon: ShieldCheck,
    desc: "FERON strictly prohibits autonomous execution of physical machine operations. Request timeouts, bounded retries, and secret redaction are enforced by default.",
  },
] as const;

export function SecuritySection() {
  return (
    <section id="security" className="landing-section landing-section--surface" aria-labelledby="security-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Security &amp; Reliability</span>
          <h2 id="security-heading" className="section-head__title">
            Engineered for multi-tenant isolation and human-controlled operations
          </h2>
          <p className="section-head__desc">
            Industrial AI requires deterministic boundaries around tenant data, retrieved documents,
            and physical safety. Every recommendation stays advisory until reviewed by an engineer.
          </p>
        </div>

        <div className="split-grid split-grid--weighted">
          <AnimatedContent distance={26} stagger={0.06} duration={0.7} threshold={0.05}>
          <ul className="card-grid-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {SECURITY_CONTROLS.map(({ title, icon: Icon, desc }) => (
              <li key={title}>
                <Card as="article" className="capability-card">
                  <div className="capability-card__body">
                    <div className="capability-card__icon">
                      <Icon size={18} aria-hidden="true" />
                    </div>
                    <h3 className="capability-card__title">{title}</h3>
                    <p className="capability-card__desc">{desc}</p>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          </AnimatedContent>

          <figure className="media-frame" style={{ margin: 0 }}>
            <img
              src="/images/maintenance-engineer.webp"
              alt="Industrial maintenance engineer analyzing equipment diagnostics on a laptop beside wiring and mechanical test frames"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              className="media-frame__img media-frame__img--landscape"
            />
            <figcaption className="media-frame__caption">
              <span>SUPERVISION: ENGINEER-IN-THE-LOOP APPROVAL</span>
              <span>ADVISORY ONLY</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
