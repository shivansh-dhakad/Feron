import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { track } from "../../lib/analytics";

const PILOT_STEPS = [
  {
    num: "01",
    title: "Scope",
    detail: "Pick one asset class and one failure mode your engineers already understand.",
  },
  {
    num: "02",
    title: "Connect",
    detail: "Load that machine's vibration traces, OEM manuals and maintenance history into an isolated organization.",
  },
  {
    num: "03",
    title: "Review",
    detail: "Compare cited findings against known outcomes before widening to more assets.",
  },
] as const;

export function ClosingCtaSection() {
  return (
    <section className="landing-section" aria-labelledby="pilot-heading">
      <div className="container">
        <div className="cta-band">
          <div className="cta-band__copy">
            <span className="section-head__eyebrow">Pilot</span>
            <h2 id="pilot-heading" className="section-head__title">
              Start with one machine and one failure mode
            </h2>
            <p className="section-head__desc">
              Prove the evidence quality on equipment and failures your team can verify, then
              extend coverage across the plant.
            </p>
            <div className="cta-band__actions">
              <Link
                to="/get-started"
                className="btn btn--primary btn--lg"
                onClick={() => track("cta_click", { location: "pilot", label: "Get Started" })}
              >
                Get Started
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="btn btn--secondary btn--lg"
                onClick={() => track("cta_click", { location: "pilot", label: "Talk to an engineer" })}
              >
                Talk to an engineer
              </Link>
            </div>
            <p className="cta-band__note">
              Advisory diagnostics only. Engineer approval stays in the loop.
            </p>
          </div>

          <ol className="cta-steps">
            {PILOT_STEPS.map((step) => (
              <li key={step.num} className="cta-step">
                <span className="cta-step__num" aria-hidden="true">{step.num}</span>
                <div>
                  <h3 className="cta-step__title">{step.title}</h3>
                  <p className="cta-step__detail">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
