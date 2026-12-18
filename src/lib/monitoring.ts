/**
 * Bug monitoring helpers with no dependencies, so unit tests can run them. Error reports from the
 * browser and the server are cleaned here before they are stored: personal data is masked, text
 * is cut to size, and the same error always gets the same fingerprint so repeats are counted on
 * one entry instead of filling the log.
 */

export type ErrorSource = "browser" | "server";

export type ErrorReport = {
  source: ErrorSource;
  message: string;
  stack?: string;
  path?: string;
  digest?: string;
  where?: string;
};

const LIMITS = { message: 300, stack: 2000, path: 200, digest: 64, where: 80 };

/** Masks emails, phone numbers and long tokens, which can turn up in error messages and URLs. */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]");
}

/** A path without its query string or hash, which may carry tokens or search terms. */
export function cleanPath(path: unknown): string {
  if (typeof path !== "string") return "";
  const bare = path.split(/[?#]/)[0] || "";
  return scrub(bare).slice(0, LIMITS.path);
}

const cut = (value: unknown, max: number): string =>
  typeof value === "string" ? scrub(value).slice(0, max) : "";

/** Validates and trims a report; returns null for anything not worth keeping. */
export function cleanReport(input: unknown): ErrorReport | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const source: ErrorSource = raw.source === "server" ? "server" : "browser";
  const message = cut(raw.message, LIMITS.message).trim();
  if (!message) return null;
  const stack = cut(raw.stack, LIMITS.stack);
  // Noise from browser extensions and harmless browser warnings.
  if (
    /(chrome|moz|safari(-web)?)-extension:\/\//.test(stack) ||
    /ResizeObserver loop/i.test(message)
  )
    return null;
  return {
    source,
    message,
    stack: stack || undefined,
    path: cleanPath(raw.path) || undefined,
    digest: cut(raw.digest, LIMITS.digest) || undefined,
    where: cut(raw.where, LIMITS.where) || undefined,
  };
}

/** Numbers, ids and quoted values vary between repeats of one error; drop them before hashing. */
function normalise(message: string): string {
  return message
    .replace(/(["'`]).*?\1/g, '""')
    .replace(/\b[0-9a-f]{8,}\b/gi, "#")
    .replace(/\d+/g, "#")
    .toLowerCase();
}

/** The first line of the stack that points at code (file and function), without line numbers. */
function firstFrame(stack?: string): string {
  const line = (stack || "").split("\n").find((l) => /\bat\b|@/.test(l)) || "";
  return line
    .replace(/:\d+(:\d+)?\)?$/, "")
    .replace(/\?[^\s)]*/, "")
    .trim();
}

/** A short stable id for an error: same message shape and place, same fingerprint. */
export function fingerprint(
  report: Pick<ErrorReport, "source" | "message" | "stack">,
): string {
  const text = `${report.source}|${normalise(report.message)}|${firstFrame(report.stack)}`;
  let hash = 5381;
  for (let i = 0; i < text.length; i++)
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return `${report.source[0]}${hash.toString(36)}`;
}

/** Crawlers and uptime checkers: not visitors, and their errors are not ours to fix. */
export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return /bot|crawl|spider|slurp|headless|lighthouse|uptime|monitor|preview|facebookexternalhit|whatsapp/i.test(
    userAgent,
  );
}

/**
 * The operator's email when an error first appears, or comes back after being ticked fixed.
 * Only the cleaned report goes in: messages are already scrubbed of emails, numbers and tokens.
 */
export function errorAlert(
  report: Pick<ErrorReport, "source" | "message" | "path" | "where">,
  kind: "new" | "back",
  link: string,
): { subject: string; text: string } {
  const short =
    report.message.length > 70
      ? `${report.message.slice(0, 67)}…`
      : report.message;
  const where =
    report.source === "browser" ? "in a visitor's browser" : "on the server";
  const subject =
    kind === "new"
      ? `New error on RSVP Studio: ${short}`
      : `An error came back: ${short}`;
  const lines = [
    kind === "new"
      ? `A new error happened ${where}.`
      : `An error you marked fixed happened again ${where}.`,
    "",
    `Message: ${report.message}`,
    report.path ? `Page: ${report.path}` : "",
    report.where ? `Where: ${report.where}` : "",
    "",
    `Details and how often it happens: ${link}`,
    "Repeats of the same error are counted there without more emails until it is ticked fixed.",
  ];
  return {
    subject,
    text: lines.filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n"),
  };
}
