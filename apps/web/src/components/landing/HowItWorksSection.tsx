const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Sensor & telemetry ingestion",
    desc: "Accelerometer vibration signals, bearing envelope readings, and operating metadata enter the Express API with strict schema validation.",
    meta: "Zod & Pydantic validation · Request-ID traced",
  },
  {
    num: "02",
    title: "ML fault classification",
    desc: "FastAPI intelligence services run PyTorch and LightGBM models to score candidate faults such as inner-race, outer-race, or rotor imbalance.",
    meta: "Deterministic feature extraction · Confidence scoring",
  },
  {
    num: "03",
    title: "Hybrid RAG & historical retrieval",
    desc: "Qdrant dense vectors and BM25 lexical search retrieve OEM manuals, while historical incident indexes surface similar resolved failures.",
    meta: "Organization-isolated collections · Metadata filtering",
  },
  {
    num: "04",
    title: "Evidence-backed synthesis",
    desc: "LangGraph coordinates LLM reasoning over retrieved passages treated as untrusted input, enforcing explicit source citations per claim.",
    meta: "OpenAI / Gemini / Ollama · Citation enforcement",
  },
  {
    num: "05",
    title: "Engineer review & maintenance report",
    desc: "MaintIQ outputs a structured inspection plan and asset health update for qualified maintenance engineers to approve and schedule.",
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
