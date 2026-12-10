import { Link } from "react-router-dom";
import { ArrowRight, Activity, Cpu, FileCheck2, Search } from "lucide-react";
import { track } from "../../lib/analytics";
import { AnimatedContent, Badge } from "../ui";

const PIPELINE_STAGES = [
  { step: "01", label: "Sensor Input", detail: "Vibration & motor signals", icon: Activity },
  { step: "02", label: "ML Diagnosis", detail: "Factory Doctor LightGBM", icon: Cpu },
  { step: "03", label: "Hybrid RAG", detail: "Qdrant + BM25 + cases", icon: Search },
  { step: "04", label: "Cited Report", detail: "Human-reviewed plan", icon: FileCheck2 },
] as const;

export function HeroSection() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="container">
        <div className="hero__grid">
          <AnimatedContent className="hero__copy" trigger="mount" distance={22} stagger={0.07} duration={0.8} blur={3}>
            <p className="hero__tagline">See Beyond the Machine.</p>
            <span className="hero__eyebrow">
              Electric motors &amp; rolling-element bearings
            </span>
            <h1 id="hero-heading" className="hero__title">
              Industrial intelligence for rotating machine fault diagnosis
            </h1>
            <p className="hero__desc">
              FERON is an engineering diagnostics platform, not a generic chatbot. It connects
              machine-learning vibration analysis, hybrid retrieval over technical manuals, and
              historical failure records into citation-backed maintenance investigations.
            </p>
            <div className="hero__ctas">
              <Link
                to="/get-started"
                className="btn btn--primary btn--lg"
                onClick={() => track("cta_click", { location: "hero", label: "Get Started" })}
              >
                Get Started
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                to="/#product-preview"
                className="btn btn--secondary btn--lg"
                onClick={() => track("cta_click", { location: "hero", label: "Explore Platform" })}
              >
                Explore Platform
              </Link>
            </div>

            <dl className="hero__meta-strip">
              <div className="hero__meta-item">
                <dt className="hero__meta-label">Primary Scope</dt>
                <dd className="hero__meta-value" style={{ margin: 0 }}>Electric Motors &amp; Bearings</dd>
              </div>
              <div className="hero__meta-item">
                <dt className="hero__meta-label">Evidence Rule</dt>
                <dd className="hero__meta-value" style={{ margin: 0 }}>Mandatory Source Citations</dd>
              </div>
              <div className="hero__meta-item">
                <dt className="hero__meta-label">Control Boundary</dt>
                <dd className="hero__meta-value" style={{ margin: 0 }}>Zero Autonomous Actuation</dd>
              </div>
            </dl>
          </AnimatedContent>

          <AnimatedContent className="hero__visual" trigger="mount" distance={28} delay={0.15} duration={0.9} blur={4}>
            <figure className="media-frame" style={{ margin: 0 }}>
              <img
                src="/images/electric-motor.webp"
                alt="Industrial finned electric motor with mounted monitoring gauges in a plant machinery room"
                width={1200}
                height={857}
                loading="eager"
                decoding="async"
                className="media-frame__img media-frame__img--hero"
              />
              <figcaption className="media-frame__caption">
                <span>ASSET CLASS: 3-PHASE INDUCTION MOTOR &amp; DRIVE ASSEMBLY</span>
                <Badge tone="info">Diagnostics</Badge>
              </figcaption>
            </figure>

            <div className="schematic" aria-label="FERON diagnostic pipeline overview">
              <div className="schematic__head">
                <span>Platform Diagnostic Flow</span>
                <span>LangGraph Orchestration</span>
              </div>
              <div className="schematic__steps">
                {PIPELINE_STAGES.map(({ step, label, detail, icon: Icon }) => (
                  <div key={step} className="schematic__node">
                    <div className="schematic__node-top">
                      <Icon size={15} aria-hidden="true" color="var(--color-link)" />
                      <span>{label}</span>
                    </div>
                    <span className="schematic__node-sub">{step} · {detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </AnimatedContent>
        </div>

        <div className="hero__standards" aria-label="Reference frameworks and intended roles">
          <div className="hero__standards-group">
            <span className="hero__standards-label">Reference frameworks</span>
            <span className="hero__standards-value">
              ISO 10816-3 severity zones · ISO 13373 condition monitoring · IEC 60034-1 machine
              classes · FMEA / RCM workflows
            </span>
          </div>
          <div className="hero__standards-group">
            <span className="hero__standards-label">Built for</span>
            <span className="hero__standards-value">
              Reliability engineers · Vibration analysts · Maintenance planners · Plant managers
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
