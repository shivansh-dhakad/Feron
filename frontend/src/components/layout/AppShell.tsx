import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  Cog,
  FileText,
  Gauge,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Search,
  Server,
  ShieldCheck,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ThemeToggle } from "../../theme/ThemeToggle";
import { BrandMark } from "../landing/BrandMark";
import { Badge, Button, Drawer, LoadingIndicator, RubberNav } from "../ui";
import { preloadRoute } from "../../lib/routeModules";

type NavItem = {
  to: string;
  label: string;
  short?: string;
  icon: typeof Home;
  permission?: Parameters<ReturnType<typeof useAuth>["hasPermission"]>[0];
};

const APP_NAV: NavItem[] = [
  { to: "/dashboard", label: "Overview", icon: Home, permission: "machines:read" },
  { to: "/machines", label: "Machines", icon: Cog, permission: "machines:read" },
  { to: "/diagnostics", label: "Diagnostics", icon: Gauge, permission: "diagnostics:read" },
  { to: "/investigations", label: "AI investigation", short: "Investigate", icon: Activity, permission: "investigations:read" },
  { to: "/knowledge", label: "Knowledge explorer", short: "Knowledge", icon: BookOpen, permission: "documents:read" },
  { to: "/maintenance", label: "Maintenance history", short: "History", icon: Wrench, permission: "machines:read" },
  { to: "/reports", label: "Reports", icon: FileText, permission: "reports:read" },
];

const MANAGEMENT_NAV: NavItem[] = [
  { to: "/admin", label: "Command center", icon: LayoutDashboard, permission: "settings:view_audit" },
  { to: "/admin/assets", label: "Asset register", icon: Boxes, permission: "settings:view_audit" },
  { to: "/admin/work-orders", label: "Work orders", icon: ClipboardList, permission: "settings:view_audit" },
  { to: "/admin/team", label: "Users and teams", icon: Users, permission: "settings:view_audit" },
  { to: "/admin/performance", label: "Plant performance", icon: BarChart3, permission: "settings:view_audit" },
  { to: "/admin/system", label: "System health", icon: Server, permission: "settings:view_audit" },
  { to: "/settings", label: "Settings", icon: ShieldCheck, permission: "settings:read" },
  { to: "/analytics/cache", label: "Cache analytics", icon: ChartNoAxesCombined, permission: "reports:read" },
  { to: "/organization", label: "Organization access", icon: Building2, permission: "settings:read" },
  { to: "/profile", label: "Profile & sessions", icon: UserRound },
];

const PUBLIC_NAV: NavItem[] = [
  { to: "/", label: "Public overview", short: "Overview", icon: Home },
  { to: "/status", label: "System status", short: "Status", icon: Activity },
  ...(import.meta.env.DEV ? [{ to: "/design-system", label: "Design system", short: "Design", icon: Palette }] : []),
];

function Brand({ to }: { to: string }) {
  return (
    <Link to={to} className="pub-brand dock__brand" aria-label="FERON home">
      <BrandMark />
    </Link>
  );
}

/** Full navigation, used inside the mobile drawer. */
function Nav({ onNavigate, authenticated, label }: { onNavigate?: () => void; authenticated: boolean; label: string }) {
  const { hasPermission } = useAuth();
  const primary = authenticated ? APP_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : PUBLIC_NAV;
  const management = authenticated ? MANAGEMENT_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : [];
  return (
    <nav className="nav" aria-label={label}>
      {authenticated ? <p className="nav__section-label">Workspace</p> : null}
      {primary.map(({ to, label: text, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} className="nav__link" onClick={onNavigate}>
          <Icon size={18} aria-hidden="true" />
          <span>{text}</span>
        </NavLink>
      ))}
      {authenticated ? (
        <>
          <p className="nav__section-label">Manage</p>
          {management.map(({ to, label: text, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/admin"} className="nav__link" onClick={onNavigate}>
              <Icon size={18} aria-hidden="true" />
              <span>{text}</span>
            </NavLink>
          ))}
        </>
      ) : null}
    </nav>
  );
}

/** Jump to any page the signed in role can open. Ctrl or Cmd plus K focuses it. */
function JumpSearch({ items }: { items: NavItem[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => item.label.toLowerCase().includes(needle));
  }, [items, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [pathname]);

  return (
    <div className="dock__searchwrap" ref={wrapRef}>
      <label className="dock__search">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Jump to page</span>
        <input
          ref={inputRef}
          value={query}
          placeholder="Jump to"
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && matches[0]) {
              event.preventDefault();
              navigate(matches[0].to);
            }
            if (event.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
        />
        <kbd>Ctrl K</kbd>
      </label>
      {open ? (
        <div className="dock__results">
          {matches.length ? (
            <ul>
              {matches.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <Link to={to}>
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dock__results-empty">No matching page</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ProfileMenu({
  displayName,
  email,
  initials,
  organization,
  role,
  items,
  onSignOut,
}: {
  displayName: string;
  email?: string;
  initials: string;
  organization?: string;
  role?: string;
  items: NavItem[];
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="dock-pop" ref={ref}>
      <button
        type="button"
        className="dock-avatar"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Account menu for ${displayName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="dock-avatar__mark">{initials}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open ? (
        <div className="dock-pop__panel">
          <div className="dock-pop__head">
            <strong>{displayName}</strong>
            {email ? <span>{email}</span> : null}
            {organization ? <Badge tone="info">{organization}{role ? ` · ${role}` : ""}</Badge> : null}
          </div>
          <div className="dock-pop__list">
            {items.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="dock-pop__item">
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
            <button type="button" className="dock-pop__item" onClick={onSignOut}>
              <LogOut size={16} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, activeOrganization, user, logout, hasPermission } = useAuth();
  useEffect(() => setMenuOpen(false), [pathname]);

  const displayName = user?.fullName ?? user?.email ?? "Account";
  const initials = useMemo(
    () => displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
    [displayName],
  );

  const primary = isAuthenticated ? APP_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : PUBLIC_NAV;
  const management = isAuthenticated ? MANAGEMENT_NAV.filter((item) => !item.permission || hasPermission(item.permission)) : [];
  const searchItems = useMemo(() => [...primary, ...management], [primary, management]);
  const activePrimary =
    primary.find((item) => (item.to === "/" ? pathname === "/" : pathname === item.to || pathname.startsWith(`${item.to}/`)))?.to ?? "";
  const primaryTabs = primary.map(({ to, label: text, short, icon: Icon }) => ({
    to,
    label: short ?? text,
    title: text,
    icon: <Icon size={16} aria-hidden="true" />,
  }));

  async function signOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      <div className="dock-wrap">
        <header className="dock">
          <Button className="dock__menu" variant="ghost" iconOnly aria-label="Open navigation" onClick={() => setMenuOpen(true)}>
            <Menu size={20} aria-hidden="true" />
          </Button>
          <Brand to={isAuthenticated ? "/dashboard" : "/"} />

          <div className="dock__tabs">
            <RubberNav
              className="dock-rubber"
              label="Primary"
              items={primaryTabs}
              activeTo={activePrimary}
              onPrefetch={preloadRoute}
              onSelect={(to) => navigate(to)}
            />
          </div>

          <div className="dock__spacer" />
          {isAuthenticated ? <JumpSearch items={searchItems} /> : null}
          <ThemeToggle />
          {isAuthenticated ? (
            <ProfileMenu
              displayName={displayName}
              email={user?.email}
              initials={initials}
              organization={activeOrganization?.organizationName}
              role={activeOrganization?.role}
              items={management}
              onSignOut={() => void signOut()}
            />
          ) : (
            <Link to="/login" className="btn btn--secondary btn--sm">Sign in</Link>
          )}
        </header>
      </div>

      <main id="main-content" className="content" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page-loading">
              <LoadingIndicator />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Navigation" side="left">
        <Nav onNavigate={() => setMenuOpen(false)} authenticated={isAuthenticated} label="Mobile" />
      </Drawer>
    </div>
  );
}