/**
 * Privacy-safe, dependency-free conversion events.
 *
 * Events are pushed to `window.dataLayer` when a tag manager is present and always
 * broadcast as a `feron:analytics` CustomEvent, so any collector can subscribe
 * without the app shipping a vendor SDK. No identifiers, cookies or free text.
 */

export type AnalyticsEvent = "cta_click" | "nav_click" | "readiness_probe";

type AnalyticsPayload = Record<string, string | number | boolean>;

declare global {
  interface Window {
    dataLayer?: AnalyticsPayload[];
  }
}

export function track(event: AnalyticsEvent, payload: AnalyticsPayload = {}) {
  if (typeof window === "undefined") return;

  const detail = { event, ...payload };

  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push(detail);
  }

  window.dispatchEvent(new CustomEvent("feron:analytics", { detail }));
}
