import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PublicFooter } from "./PublicFooter";
import { PublicNavbar } from "./PublicNavbar";

export function PublicLayout() {
  const { pathname, hash, key } = useLocation();

  // `key` changes on every navigation, so clicking the active section link again re-scrolls to it.
  useEffect(() => {
    if (!hash) {
      window.scrollTo?.(0, 0);
      return;
    }

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    document
      .getElementById(hash.slice(1))
      ?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [pathname, hash, key]);

  // The sign-in page is a focused, full-screen flow, so the top navigation is hidden there.
  const hideNavbar = pathname === "/login";

  return (
    <div className="public-page">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {hideNavbar ? null : <PublicNavbar />}
      <main id="main-content" className="public-main" tabIndex={-1}>
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
