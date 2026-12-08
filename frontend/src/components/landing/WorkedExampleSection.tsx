import { Badge, Card } from "../ui";

/** Deterministic illustrative waveform: BPFO impulse train over a noisy carrier. */
function buildTrace() {
  const points: string[] = [];
  const samples = 220;
  for (let i = 0; i < samples; i += 1) {
    const t = i / samples;
    const carrier = Math.sin(t * Math.PI * 2 * 26) * 5;
    const noise = Math.sin(i * 12.9898) * 3.5 + Math.cos(i * 4.1414) * 2.5;
    const impulse = i % 20 === 0 ? 15 : i % 20 === 1 ? -9 : 0;
    const y = 60 - (carrier + noise + impulse);
    points.push(`${(t * 300).toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(" ");
}

const TRACE_POINTS = buildTrace();

const FEATURES = [
  { label: "BPFO harmonic energy", value: "3.58× baseline" },
  { label: "Envelope kurtosis", value: "4.6" },
  { label: "Crest factor", value: "4.1" },
  { label: "HF band RMS", value: "+38%" },
] as const;

const CITATIONS = [
  {
    source: "Motor maintenance manual · §5.3 · p. 118",
    quote:
      "Outer-race spalling produces BPFO harmonics with sidebands spaced at shaft speed; confirm with envelope analysis before teardown.",
  },
  {
    source: "Bearing installation guide · §4.2 · p. 27",
    quote:
      "Repeated impacts at the ball-pass frequency of the outer race indicate a localized defect on the raceway surface.",
  },
  {
    source: "Case record CASE-2291 · 1,480 rpm drive motor",
    quote:
      "Comparable BPFO signature on the drive-end bearing; replacement completed at the next planned outage with no secondary damage.",
  },
] as const;

const REPORT = [
  { label: "Asset", value: "75 kW drive motor · DE bearing 6312" },
  { label: "Finding", value: "Outer-race defect progressing (BPFO harmonics, kurtosis 4.6)" },
  { label: "Recommended action", value: "Schedule bearing replacement at next planned outage; trend envelope weekly" },
  { label: "Evidence", value: "3 / 3 citations validated · model + manual + case record" },
  { label: "Status", value: "Draft for engineer approval · advisory only" },
] as const;

export function WorkedExampleSection() {
  return (
    <section id="worked-example" className="landing-section" aria-labelledby="worked-example-heading">
      <div className="container">
        <div className="section-head">
          <span className="section-head__eyebrow">Worked Example</span>
          <h2 id="worked-example-heading" className="section-head__title">
            One trace, from model output to an engineer-approved action
          </h2>
          <p className="section-head__desc">
            A representative investigation end to end: the ingested vibration trace, the fault
            class the model scored, the manual and case citations it retrieved, and the report an
            engineer reviews. Values are illustrative of the workflow, not a benchmark.
          </p>
        </div>

        <div className="example-grid">
          <Card
            title="1 · Vibration trace"
            headerAction={<Badge tone="neutral">2,048 samples</Badge>}
          >
            <figure style={{ margin: 0 }}>
              <svg
                className="example-trace"
                viewBox="0 0 300 80"
                role="img"
                aria-label="Illustrative acceleration waveform with regularly spaced impact spikes at the outer-race ball-pass frequency"
              >
                <line x1="0" y1="60" x2="300" y2="60" stroke="var(--color-border)" strokeWidth="0.6" />
                <line x1="0" y1="30" x2="300" y2="30" stroke="var(--color-border)" strokeWidth="0.4" strokeDasharray="2 3" />
                <polyline
                  points={TRACE_POINTS}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
              </svg>
              <figcaption className="example-meta">
                <span>DE radial · 2,048 Hz sampling</span>
                <span>1,480 rpm</span>
                <span>78% load</span>
                <span>8.4 s window</span>
              </figcaption>
            </figure>
          </Card>

          <Card
            title="2 · ML diagnosis"
            headerAction={<Badge tone="info">Factory Doctor</Badge>}
          >
            <div className="example-score">
              <span className="example-score__label">Outer race defect (BPFO)</span>
              <span className="example-score__value">91%</span>
            </div>
            <div className="example-confidence" aria-hidden="true">
              <span style={{ width: "91%" }} />
            </div>
            <p className="example-note">
              Runner-up: ball spin frequency (BSF) · 0.05. Confidence is model evidence, not a
              confirmed fault.
            </p>
            <dl className="example-list">
              {FEATURES.map((feature) => (
                <div key={feature.label}>
                  <dt>{feature.label}</dt>
                  <dd>{feature.value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card
            title="3 · Retrieved citations"
            headerAction={<Badge tone="success">3 / 3 validated</Badge>}
          >
            <ul className="example-citations">
              {CITATIONS.map((citation) => (
                <li key={citation.source} className="example-citation">
                  <span className="example-citation__source">{citation.source}</span>
                  <p>&ldquo;{citation.quote}&rdquo;</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="4 · Report excerpt" headerAction={<Badge tone="warning">Draft</Badge>}>
            <dl className="example-list example-list--stacked">
              {REPORT.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="example-note">
              Requires engineer sign-off before scheduling. FERON never actuates machinery.
            </p>
          </Card>
        </div>
      </div>
    </section>
  );
}
