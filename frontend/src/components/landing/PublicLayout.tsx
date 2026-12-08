import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PublicFooter } from "./PublicFooter";
import { PublicNavbar } from "./PublicNavbar";

export function PublicLayout() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "auto" });
        return;
      }
    }
    window.scrollTo?.(0, 0);
  }, [pathname, hash]);

  return (
    <div className="public-page">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <PublicNavbar />
      <main id="main-content" className="public-main" tabIndex={-1}>
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
