import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { Button, Drawer, ResponsiveContainer } from "../ui";
import { BrandMark } from "./BrandMark";

const NAV_LINKS = [
  { to: "/#product-preview", label: "Product" },
  { to: "/#capabilities", label: "Capabilities" },
  { to: "/#architecture", label: "Technology" },
  { to: "/docs", label: "Documentation" },
] as const;

export function PublicNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, hash } = useLocation();
  const { isAuthenticated, logout } = useAuth();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, hash]);

  return (
    <header className="pub-nav-wrap">
      <ResponsiveContainer>
        <div className="pub-nav">
          <Link to="/" className="pub-brand" aria-label="MaintIQ home">
            <BrandMark />
          </Link>

          <nav className="pub-nav__links" aria-label="Primary">
            {NAV_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="pub-nav__link">
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="pub-nav__actions">
            <ThemeToggle />
            {isAuthenticated ? (
              <>
                <Link to="/profile" className="btn btn--primary btn--sm">
                  Workspace
                </Link>
                <Button variant="ghost" size="sm" onClick={() => void logout()}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost btn--sm">
                  Login
                </Link>
                <Link to="/get-started" className="btn btn--primary btn--sm">
                  Get Started
                </Link>
              </>
            )}
          </div>

          <div className="pub-nav__mobile-controls">
            <ThemeToggle />
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={18} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </ResponsiveContainer>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="MaintIQ Navigation" side="right">
        <nav className="pub-drawer-nav" aria-label="Mobile navigation">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="pub-drawer-nav__link"
              onClick={() => setMenuOpen(false)}
            >
              <span>{item.label}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </nav>

        <div className="pub-drawer-nav__actions">
          {isAuthenticated ? (
            <>
              <Link to="/profile" className="btn btn--primary" onClick={() => setMenuOpen(false)}>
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
