"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Sends a small JSON body without holding up the page (sendBeacon when it exists). */
function send(path: string, body: unknown): void {
  const data = JSON.stringify(body);
  try {
    if (navigator.sendBeacon?.(path, new Blob([data], { type: "text/plain" })))
      return;
  } catch {
    // fall through to fetch
  }
  void fetch(path, { method: "POST", body: data, keepalive: true }).catch(
    () => {},
  );
}

/** Visitors who asked not to be tracked aren't counted (errors are still reported, scrubbed). */
function trackingAllowed(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack !== "1" && nav.globalPrivacyControl !== true;
}

let reported = 0;

/** Reports a browser error, at most ten per page load. */
export function reportBrowserError(
  error: unknown,
  extra: { digest?: string; where?: string } = {},
): void {
  if (reported >= 10) return;
  reported += 1;
  const err = error instanceof Error ? error : new Error(String(error));
  send("/api/report-error", {
    message: err.message,
    stack: err.stack,
    path: window.location.pathname,
    ...extra,
  });
}

/**
 * Counts page views (no cookies, nothing about the visitor) and reports browser errors. Rendered
 * once in the root layout; the dashboard isn't counted.
 */
export function SiteMonitor() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/dashboard") || !trackingAllowed())
      return;
    send("/api/track", { m: "page_view", k: pathname });
  }, [pathname]);

  useEffect(() => {
    const onError = (event: ErrorEvent) =>
      reportBrowserError(event.error ?? event.message, { where: "window" });
    const onRejection = (event: PromiseRejectionEvent) =>
      reportBrowserError(event.reason, { where: "promise" });
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
