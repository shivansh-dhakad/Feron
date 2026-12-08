import { Link } from "react-router-dom";
import { ResponsiveContainer } from "../ui";
import { BrandMark } from "./BrandMark";

export function PublicFooter() {
  return (
    <footer className="pub-footer">
      <ResponsiveContainer>
        <div className="pub-footer__grid">
          <div className="stack">
            <Link to="/" className="pub-brand" aria-label="FERON home">
              <BrandMark />
            </Link>
            <p className="section-head__desc" style={{ fontSize: "var(--text-sm)", maxWidth: "24rem" }}>
              Industrial intelligence and predictive maintenance platform for electric motors and rolling-element bearings.
            </p>
          </div>

          <div>
            <h2 className="pub-footer__heading">Platform</h2>
            <ul className="pub-footer__list">
              <li><Link to="/#problem-solution" className="pub-footer__link">About</Link></li>
              <li><Link to="/#capabilities" className="pub-footer__link">Capabilities</Link></li>
              <li><Link to="/#architecture" className="pub-footer__link">Technology</Link></li>
              <li><Link to="/status" className="pub-footer__link">System Status</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="pub-footer__heading">Resources</h2>
            <ul className="pub-footer__list">
              <li><Link to="/docs" className="pub-footer__link">Documentation</Link></li>
              <li><Link to="/get-started" className="pub-footer__link">Get Started</Link></li>
              <li><Link to="/contact" className="pub-footer__link">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="pub-footer__heading">Governance</h2>
            <ul className="pub-footer__list">
              <li><Link to="/privacy" className="pub-footer__link">Privacy</Link></li>
              <li><Link to="/terms" className="pub-footer__link">Terms</Link></li>
              <li><Link to="/#security" className="pub-footer__link">Security & Safety</Link></li>
            </ul>
          </div>
        </div>

        <div className="pub-footer__bottom">
          <span>FERON Industrial Intelligence · See Beyond the Machine.</span>
          <span>Human-reviewed diagnostics. Zero autonomous machine actuation.</span>
        </div>
      </ResponsiveContainer>
    </footer>
  );
}
