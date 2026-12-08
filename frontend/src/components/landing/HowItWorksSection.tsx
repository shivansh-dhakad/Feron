import { AnimatedContent } from "../ui";

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Sensor & telemetry ingestion",
    desc: "A validated vibration trace and operating metadata enter the application through the diagnostics workflow.",
    meta: "Zod & Pydantic validation · Request-ID traced",
  },
  {
    num: "02",
    title: "ML fault classification",
    desc: "The Factory Doctor LightGBM pipeline calculates its documented vibration features and returns class scores with model metadata.",
    meta: "scikit-learn pipeline · Confidence is not a confirmed fault",
  },
  {
    num: "03",
    title: "Hybrid RAG & historical retrieval",
    desc: "Qdrant dense vectors and BM25 lexical search retrieve organization-scoped manual passages; maintenance cases are ranked separately by lexical overlap.",
    meta: "Organization-isolated collections · Metadata filtering",
  },
  {
    num: "04",
    title: "Evidence-backed synthesis",
    desc: "LangGraph coordinates structured synthesis over untrusted evidence, validates citations, and can abstain when evidence is insufficient.",
    meta: "Deployment-configured providers · Evidence validation",
  },
  {
    num: "05",
    title: "Engineer review & maintenance report",
    desc: "FERON outputs a structured inspection plan and asset health update for qualified maintenance engineers to approve and schedule.",
    meta: "Human-in-the-loop · No autonomous physical actuation",
  },
] as const;

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="landing-section landing-section--surface" aria-labelledby="workflow-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">How It Works</span>
          <h2 id="workflow-heading" className="section-head__title">
            From raw vibration input to an auditable maintenance report
          </h2>
          <p className="section-head__desc">
            Each investigation follows a traceable five-stage pipeline so reliability teams can
            inspect both the model evidence and the underlying manual references.
          </p>
        </div>

        <div className="split-grid split-grid--weighted">
          <AnimatedContent distance={24} stagger={0.05} duration={0.7} threshold={0.05}>
          <ol className="workflow-list">
            {WORKFLOW_STEPS.map((step) => (
              <li key={step.num} className="workflow-step">
                <span className="workflow-step__num" aria-hidden="true">{step.num}</span>
                <div>
                  <h3 className="workflow-step__title">{step.title}</h3>
                  <p className="workflow-step__desc">{step.desc}</p>
                  <p className="workflow-step__meta">{step.meta}</p>
                </div>
              </li>
            ))}
          </ol>
          </AnimatedContent>

          <div className="stack">
            <figure className="media-frame" style={{ margin: 0 }}>
              <img
                src="/images/vibration-monitoring.webp"
                alt="Industrial compressor and pump housing fitted with a pressure and condition monitoring gauge"
                width={1200}
                height={675}
                loading="lazy"
                decoding="async"
                className="media-frame__img media-frame__img--wide"
              />
              <figcaption className="media-frame__caption">
                <span>FIELD INSTRUMENTATION: CONDITION MONITORING POINT</span>
                <span>TELEMETRY CAPTURE</span>
              </figcaption>
            </figure>

            <div className="schematic">
              <div className="schematic__head">
                <span>Traceability Guarantees</span>
                <span>End-to-End</span>
              </div>
              <p className="comparison-item__desc">
                Every API request carries an <code>x-request-id</code> across the Express gateway,
                FastAPI intelligence service, and structured logs so diagnostic runs remain
                reproducible and inspectable.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
