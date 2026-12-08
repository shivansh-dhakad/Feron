import { Link } from "react-router-dom";

const FAQ_ITEMS = [
  {
    question: "What equipment does FERON diagnose?",
    answer:
      "Electric motors and rolling-element bearings. Investigations take a validated vibration trace with operating metadata, score it against the packaged Factory Doctor fault classes, and retrieve manual and case evidence for the resulting finding.",
  },
  {
    question: "Is our documentation or telemetry used to train models?",
    answer:
      "Uploaded manuals, telemetry and maintenance records are organization-scoped records in PostgreSQL and Qdrant. The diagnostic model ships pre-trained; the language-model provider used for synthesis is selected by deployment configuration, including a self-hosted Ollama instance.",
  },
  {
    question: "Can FERON act on a machine by itself?",
    answer:
      "No. Every investigation is advisory. Reports are drafts for a qualified maintenance engineer to review and schedule, and autonomous execution of physical machine operations is prohibited by design.",
  },
  {
    question: "How does FERON fit with our existing systems?",
    answer:
      "The platform exposes versioned REST contracts shared by the web app, API gateway and ML service, with per-organization records and machine maintenance history. A direct CMMS connector is not part of this build; historical records are loaded through the platform's own maintenance data.",
  },
  {
    question: "What does a pilot involve?",
    answer:
      "Usually one machine and one failure mode your team already understands: load its vibration traces, OEM manuals and repair history, then compare cited investigations with the outcome your engineers know. Scope stays small until the evidence quality is proven.",
  },
  {
    question: "What happens when a dependency is down?",
    answer:
      "The public readiness console reports which dependency is degraded and when the last successful check ran. Retrieval and synthesis abstain when evidence is insufficient rather than inventing an answer.",
  },
] as const;

export function FaqSection() {
  return (
    <section id="faq" className="landing-section" aria-labelledby="faq-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Evaluation Questions</span>
          <h2 id="faq-heading" className="section-head__title">
            What reliability teams ask before a technical trial
          </h2>
          <p className="section-head__desc">
            Short answers to the checks that come up during evaluation. The{" "}
            <Link to="/docs">architecture documentation</Link> covers contracts, deployment and
            evidence boundaries in more depth.
          </p>
        </div>

        <div className="faq-grid">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="faq-item">
              <summary className="faq-item__summary">{item.question}</summary>
              <p className="faq-item__answer">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
