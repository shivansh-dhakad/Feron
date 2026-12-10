import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, Menu } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { roleHome } from "../../lib/home";
import { track } from "../../lib/analytics";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { Button, Drawer, RubberNav } from "../ui";
import { BrandMark } from "./BrandMark";

const NAV_LINKS = [
  { to: "/#problem-solution", label: "Problem" },
  { to: "/#capabilities", label: "Capabilities" },
  { to: "/#how-it-works", label: "How it works" },
  { to: "/#architecture", label: "Technology" },
  { to: "/#product-preview", label: "Product" },
  { to: "/#evaluation", label: "Evaluation" },
  { to: "/#security", label: "Security" },
] as const;

export function PublicNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, logout, activeOrganization } = useAuth();
  const workspaceHome = roleHome(activeOrganization?.role);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, hash]);

  const activeTo =
    pathname === "/docs"
      ? "/docs"
      : (pathname === "/" && hash && NAV_LINKS.find((item) => item.to === `/${hash}`)?.to) || "/";

  return (
    <header className="pub-dock-wrap">
      <div className="pub-dock">
        <Link to="/" className="pub-brand pub-dock__brand" aria-label="FERON home">
          <BrandMark />
        </Link>

        <div className="pub-dock__nav">
          <RubberNav items={NAV_LINKS} activeTo={activeTo} onSelect={(to) => navigate(to)} />
        </div>

        <div className="pub-dock__actions">
          <Link to="/docs" className="pub-dock__docs">
            Docs
          </Link>
          <ThemeToggle />
          {isAuthenticated ? (
            <>
              <Link to={workspaceHome} className="btn btn--primary btn--sm pub-dock__cta">
                Workspace
              </Link>
              <Button variant="ghost" size="sm" onClick={() => void logout()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" className="pub-dock__signin">
                Login
              </Link>
              <Link
                to="/get-started"
                className="btn btn--primary btn--sm pub-dock__cta"
                onClick={() => track("cta_click", { location: "nav", label: "Get Started" })}
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <div className="pub-dock__mobile">
          <ThemeToggle />
          <Button
            variant="secondary"
            size="sm"
            iconOnly
            className="pub-dock__menu"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={18} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="FERON Navigation" side="right">
        <nav className="pub-drawer-nav" aria-label="Mobile navigation">
          {NAV_LINKS.map((item, i) => (
            <Link
              key={item.to}
              to={item.to}
              className="pub-drawer-nav__link"
              aria-current={item.to === activeTo ? "page" : undefined}
              style={{ "--drawer-index": i } as CSSProperties}
              onClick={() => setMenuOpen(false)}
            >
              <span>{item.label}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
          <Link
            to="/docs"
            className="pub-drawer-nav__link"
            aria-current={pathname === "/docs" ? "page" : undefined}
            style={{ "--drawer-index": NAV_LINKS.length } as CSSProperties}
            onClick={() => setMenuOpen(false)}
          >
            <span>Documentation</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </nav>

        <div className="pub-drawer-nav__actions">
          {isAuthenticated ? (
            <>
              <Link to={workspaceHome} className="btn btn--primary" onClick={() => setMenuOpen(false)}>
                Workspace
              </Link>
              <Button
                variant="secondary"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn--secondary" onClick={() => setMenuOpen(false)}>
                Login
              </Link>
              <Link to="/get-started" className="btn btn--primary" onClick={() => setMenuOpen(false)}>
                Get Started
              </Link>
            </>
          )}
        </div>
      </Drawer>
    </header>
  );
}
