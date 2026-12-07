import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card } from "../ui";

const PROBLEMS = [
  {
    title: "Fragmented telemetry and manual records",
    desc: "Vibration spectra, bearing frequencies, OEM service manuals, and CMMS logs live in separate silos during an active fault.",
  },
  {
    title: "Slow tribal-knowledge handoffs",
    desc: "When a recurring bearing or stator anomaly appears, engineers spend hours searching past incident notes across shifts.",
  },
  {
    title: "Unverified AI chatbot guesses",
    desc: "General-purpose chat tools hallucinate torque specs, omit source citations, and cannot classify raw motor sensor patterns.",
  },
] as const;

const SOLUTIONS = [
  {
    title: "ML classification paired with retrieval",
    desc: "PyTorch and LightGBM models score motor and bearing fault signatures before invoking language-model synthesis.",
  },
  {
    title: "Hybrid RAG over plant documentation",
    desc: "Dense Qdrant embeddings and BM25 keyword search surface exact manual procedures and fault tolerances with citations.",
  },
  {
    title: "Historical case grounding",
    desc: "Past failure work orders and verified root causes inform every investigation while keeping human engineers in control.",
  },
] as const;

export function ProblemSolutionSection() {
  return (
    <section id="problem-solution" className="landing-section landing-section--surface" aria-labelledby="problem-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Problem &amp; Solution</span>
          <h2 id="problem-heading" className="section-head__title">
            Why plant fault investigation needs grounded engineering evidence
          </h2>
          <p className="section-head__desc">
            Diagnosing rotating machinery requires deterministic signal features, exact OEM
            documentation, and institutional repair history working together.
          </p>
        </div>

        <div className="split-grid">
          <div className="stack">
            <Card title="The fault investigation bottleneck">
              <ul className="comparison-list">
                {PROBLEMS.map((item) => (
                  <li key={item.title} className="comparison-item">
                    <AlertTriangle size={18} className="comparison-item__icon" aria-hidden="true" />
                    <div>
                      <h3 className="comparison-item__title">{item.title}</h3>
                      <p className="comparison-item__desc">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="How MaintIQ resolves the gap">
              <ul className="comparison-list">
                {SOLUTIONS.map((item) => (
                  <li key={item.title} className="comparison-item">
                    <CheckCircle2 size={18} className="comparison-item__icon comparison-item__icon--accent" aria-hidden="true" />
                    <div>
                      <h3 className="comparison-item__title">{item.title}</h3>
                      <p className="comparison-item__desc">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <figure className="media-frame" style={{ margin: 0 }}>
            <img
              src="/images/factory-environment.webp"
              alt="Industrial manufacturing and metal fabrication factory floor with machining stations and safety zones"
              width={1400}
              height={933}
              loading="lazy"
              decoding="async"
              className="media-frame__img media-frame__img--landscape"
            />
            <figcaption className="media-frame__caption">
              <span>ENVIRONMENT: PRODUCTION PLANT &amp; SHOP FLOOR ASSETS</span>
              <span>ISO-ALIGNED WORKFLOWS</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
