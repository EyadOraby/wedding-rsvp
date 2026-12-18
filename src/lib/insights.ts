/**
 * Visit counts with no cookies and no personal data: RSVP Studio only counts how many times
 * something happened each day (a page opened, a reply sent, an account created). No visitor id,
 * IP address or browser details are stored. Browsers that send "Do Not Track" or Global Privacy
 * Control are not counted at all.
 */

export const METRICS = ["page_view", "reply_sent", "signup"] as const;
export type Metric = (typeof METRICS)[number];

export type StatEvent = { metric: Metric; key: string };

/** Pages hosts use while signed in, or machines call: never counted. */
const SKIP = /^\/(dashboard|api|_next)(\/|$)/;

/**
 * Validates a page view from the browser. Event pages are grouped (`/e/*`), so no single
 * couple's page or guest link stands out in the counts.
 */
export function cleanEvent(input: unknown): StatEvent | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (raw.m !== "page_view") return null;
  let key = typeof raw.k === "string" ? raw.k : "";
  key = (key.split(/[?#]/)[0] || "").toLowerCase();
  if (!key.startsWith("/")) key = "/";
  if (SKIP.test(key)) return null;
  key = key.replace(/^\/e\/.+/, "/e/*");
  key = key.replace(/[^a-z0-9\-/*._~%]/g, "").slice(0, 120);
  return { metric: "page_view", key };
}

/** The calendar day in UTC, as YYYY-MM-DD (sorts and compares as text). */
export function utcDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** The list of days from `days - 1` days ago to today, oldest first. */
export function lastDays(days: number, now: Date = new Date()): string[] {
  return Array.from({ length: days }, (_, i) =>
    utcDay(new Date(now.getTime() - (days - 1 - i) * 864e5)),
  );
}

export type StatRow = {
  day: string;
  metric: string;
  key: string;
  count: number;
};

/** Totals per metric, per day for a metric, and the most counted keys for a metric. */
export function summarise(rows: StatRow[]) {
  const totals: Record<string, number> = {};
  const byDay: Record<string, Record<string, number>> = {};
  const byKey: Record<string, Record<string, number>> = {};
  for (const row of rows) {
    totals[row.metric] = (totals[row.metric] ?? 0) + row.count;
    const days = (byDay[row.metric] ??= {});
    days[row.day] = (days[row.day] ?? 0) + row.count;
    const keys = (byKey[row.metric] ??= {});
    keys[row.key] = (keys[row.key] ?? 0) + row.count;
  }
  return {
    total: (metric: string) => totals[metric] ?? 0,
    day: (metric: string, day: string) => byDay[metric]?.[day] ?? 0,
    top: (metric: string, limit = 8) =>
      Object.entries(byKey[metric] ?? {})
        .filter(([key]) => key)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit),
  };
}

/** The emails allowed to see errors and counts (ADMIN_EMAILS, comma-separated). */
export function adminEmails(
  value: string | undefined = process.env.ADMIN_EMAILS,
): string[] {
  return (value ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

export function isAdminEmail(
  email: string | null | undefined,
  value?: string,
): boolean {
  return (
    Boolean(email) && adminEmails(value).includes(String(email).toLowerCase())
  );
}
