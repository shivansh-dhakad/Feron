import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  BookOpen,
  Building2,
  ChartNoAxesCombined,
  ChevronDown,
  Cog,
  FileText,
  Gauge,
  Home,
  Menu,
  Palette,
  ShieldCheck,
  UserRound,
  Wrench,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { BrandMark } from "../landing/BrandMark";
import { Badge, Button, Drawer } from "../ui";

type NavItem = { to: string; label: string; icon: typeof Home; permission?: Parameters<ReturnType<typeof useAuth>["hasPermission"]>[0] };

const APP_NAV: NavItem[] = [
  { to: "/dashboard", label: "Overview", icon: Home, permission: "machines:read" },
  { to: "/machines", label: "Machines", icon: Cog, permission: "machines:read" },
  { to: "/diagnostics", label: "Diagnostics", icon: Gauge, permission: "diagnostics:read" },
  { to: "/investigations", label: "AI investigation", icon: Activity, permission: "investigations:read" },
  { to: "/knowledge", label: "Knowledge explorer", icon: BookOpen, permission: "documents:read" },
  { to: "/maintenance", label: "Maintenance history", icon: Wrench, permission: "machines:read" },
  { to: "/reports", label: "Reports", icon: FileText, permission: "reports:read" },
];

const MANAGEMENT_NAV: NavItem[] = [
  { to: "/settings", label: "Settings", icon: ShieldCheck, permission: "settings:read" },
  { to: "/analytics/cache", label: "Cache analytics", icon: ChartNoAxesCombined, permission: "reports:read" },
  { to: "/organization", label: "Organization access", icon: Building2, permission: "settings:read" },
  { to: "/profile", label: "Profile & sessions", icon: UserRound },
];

const PUBLIC_NAV: NavItem[] = [
  { to: "/", label: "Public overview", icon: Home },
  { to: "/status", label: "System status", icon: Activity },
  ...(import.meta.env.DEV ? [{ to: "/design-system", label: "Design system", icon: Palette }] : []),
];

const TITLES: Record<string, string> = {
  dashboard: "Overview",
  machines: "Machines",
  diagnostics: "Diagnostics",
  investigations: "AI investigation",
  knowledge: "Knowledge explorer",
  maintenance: "Maintenance history",
  reports: "Reports",
  settings: "Settings",
  profile: "Profile & sessions",
  organization: "Organization access",
  status: "System status",
  analytics: "Analytics",
};

function Brand() {
  return <Link to="/" className="pub-brand" aria-label="MaintIQ home"><BrandMark /></Link>;
}

function Nav({ onNavigate, authenticated }: { onNavigate?: () => void; authenticated: boolean }) {
  const { hasPermission } = useAuth();
  const primary = authenticated ? APP_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : PUBLIC_NAV;
  const management = authenticated ? MANAGEMENT_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : [];
  return (
    <nav className="nav" aria-label="Primary">
      {authenticated ? <p className="nav__section-label">Workspace</p> : null}
      {primary.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} className="nav__link" onClick={onNavigate}>
          <Icon size={18} aria-hidden="true" /><span>{label}</span>
        </NavLink>
      ))}
      {authenticated ? <>
        <p className="nav__section-label">Manage</p>
        {management.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className="nav__link" onClick={onNavigate}>
            <Icon size={18} aria-hidden="true" /><span>{label}</span>
          </NavLink>
        ))}
      </> : null}
    </nav>
  );
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) return <nav className="breadcrumbs" aria-label="Breadcrumb"><span>Public</span></nav>;
  const current = parts[0] === "machines" && parts.length > 1 ? "Machine details" : TITLES[parts[0] ?? ""] ?? parts[0];
  return <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/dashboard">Workspace</Link><span aria-hidden="true">/</span><span aria-current="page">{current}</span></nav>;
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, activeOrganization, user, logout } = useAuth();
  useEffect(() => setMenuOpen(false), [pathname]);
  const displayName = user?.fullName ?? user?.email ?? "Account";
  const initials = useMemo(() => displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(), [displayName]);

  async function signOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <div className="sidebar__brand"><Brand /></div>
        <Nav authenticated={isAuthenticated} />
        {isAuthenticated && activeOrganization ? <div className="sidebar__workspace"><span>Active workspace</span><strong>{activeOrganization.organizationName}</strong><Badge tone="info">{activeOrganization.role}</Badge></div> : null}
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar__start">
            <Button className="topbar__menu" variant="ghost" iconOnly aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} aria-hidden="true" /></Button>
            <div className="topbar__brand"><Brand /></div>
            <Breadcrumbs pathname={pathname} />
          </div>
          <div className="topbar__end">
            {isAuthenticated && activeOrganization ? <Badge tone="info" className="topbar__org">{activeOrganization.organizationName} · {activeOrganization.role}</Badge> : null}
            {isAuthenticated ? <details className="topbar-popover">
              <summary aria-label="Notifications"><Bell size={18} aria-hidden="true" /><span className="sr-only">Notifications</span></summary>
              <div className="topbar-popover__panel"><strong>Notifications</strong><p>No notification feed is configured for this workspace.</p><Link to="/investigations">Review investigations</Link></div>
            </details> : null}
            <ThemeToggle />
            {isAuthenticated ? <details className="topbar-popover topbar-profile">
              <summary aria-label={`Open profile menu for ${displayName}`}><span className="topbar-avatar">{initials}</span><ChevronDown size={14} aria-hidden="true" /></summary>
              <div className="topbar-popover__panel topbar-profile__panel"><strong>{displayName}</strong><span>{user?.email}</span><Link to="/profile">Profile & sessions</Link><Link to="/settings">Workspace settings</Link><button type="button" onClick={() => void signOut()}>Sign out</button></div>
            </details> : <Link to="/login" className="btn btn--secondary btn--sm">Sign in</Link>}
          </div>
        </header>
        <main id="main-content" className="content" tabIndex={-1}><Outlet /></main>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Navigation" side="left"><Nav onNavigate={() => setMenuOpen(false)} authenticated={isAuthenticated} /></Drawer>
    </div>
  );
}
