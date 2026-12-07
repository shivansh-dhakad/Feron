import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, Menu, Palette, Wrench } from "lucide-react";
import { Button, Drawer } from "../ui";
import { ThemeToggle } from "../../theme/ThemeToggle";

const NAV = [
  { to: "/status", label: "System status", icon: Activity },
  ...(import.meta.env.DEV ? [{ to: "/design-system", label: "Design system", icon: Palette }] : []),
];

function Brand() {
  return (
    <>
      <span className="brand-mark" aria-hidden="true"><Wrench size={16} /></span>
      <span className="brand-name">MaintIQ</span>
    </>
  );
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="nav" aria-label="Primary">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className="nav__link" onClick={onNavigate}>
          <Icon size={18} aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <div className="sidebar__brand"><Brand /></div>
        <Nav />
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar__start">
            <Button className="topbar__menu" variant="ghost" iconOnly aria-label="Open navigation" onClick={() => setMenuOpen(true)}>
              <Menu size={20} aria-hidden="true" />
            </Button>
            <div className="topbar__brand"><Brand /></div>
          </div>
          <div className="topbar__end"><ThemeToggle /></div>
        </header>
        <main id="main-content" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Navigation" side="left">
        <Nav onNavigate={() => setMenuOpen(false)} />
      </Drawer>
    </div>
  );
}
