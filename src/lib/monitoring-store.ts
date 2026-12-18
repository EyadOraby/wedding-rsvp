import { prisma } from "@/lib/db";
import { sendLater } from "@/lib/email";
import { adminEmails, utcDay, type StatEvent } from "@/lib/insights";
import { errorAlert, fingerprint, type ErrorReport } from "@/lib/monitoring";
import { siteUrl } from "@/lib/site-url";

/**
 * Server-side writers for the error log and the daily counts. Both are best effort: a failure is
 * written to the server log and never breaks the page or request that triggered it.
 */

// Repeats of one error within a few seconds are added up in memory and written together, so a
// burst (a broken page opened many times) costs one database write instead of hundreds.
const QUIET_MS = 5_000;
const pending = new Map<string, { n: number; at: number }>();

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

/** One email to the operator (ALERT_EMAIL, or the first of ADMIN_EMAILS); none if neither is set. */
function alertOperator(report: ErrorReport, kind: "new" | "back"): void {
  const to = process.env.ALERT_EMAIL?.trim() || adminEmails()[0];
  if (!to) return;
  const { subject, text } = errorAlert(
    report,
    kind,
    `${siteUrl()}/dashboard/monitoring`,
  );
  sendLater([
    {
      to,
      subject,
      text,
      html: `<pre style="font: 14px/1.5 ui-monospace, monospace; white-space: pre-wrap">${escapeHtml(text)}</pre>`,
    },
  ]);
}

export async function recordError(
  report: ErrorReport,
  now: number = Date.now(),
): Promise<void> {
  const fp = fingerprint(report);
  const seen = pending.get(fp);
  if (seen && now - seen.at < QUIET_MS) {
    seen.n += 1;
    return;
  }
  const extra = seen?.n ?? 0;
  pending.set(fp, { n: 0, at: now });
  if (pending.size > 500) pending.clear();

  const at = new Date(now);
  try {
    const existing = await prisma.errorLog.findUnique({
      where: { fingerprint: fp },
    });
    if (existing) {
      await prisma.errorLog.update({
        where: { id: existing.id },
        data: {
          count: { increment: 1 + extra },
          lastSeen: at,
          resolved: false,
          path: report.path ?? existing.path,
          digest: report.digest ?? existing.digest,
        },
      });
      // One email when an error ticked fixed comes back; plain repeats only add to the count.
      if (existing.resolved) alertOperator(report, "back");
      return;
    }
    await prisma.errorLog.create({
      data: {
        fingerprint: fp,
        source: report.source,
        message: report.message,
        stack: report.stack,
        path: report.path,
        digest: report.digest,
        place: report.where,
        count: 1 + extra,
        firstSeen: at,
        lastSeen: at,
      },
    });
    alertOperator(report, "new");
  } catch (error) {
    console.error(
      `Could not record ${report.source} error`,
      error instanceof Error ? error.name : error,
    );
  }
}

/** Adds one to today's count for this metric and key. */
export async function bumpStat(
  event: StatEvent,
  now: Date = new Date(),
): Promise<void> {
  const day = utcDay(now);
  const slot = `${day}|${event.metric}|${event.key}`;
  try {
    await prisma.dailyStat.upsert({
      where: { slot },
      create: { slot, day, metric: event.metric, key: event.key, count: 1 },
      update: { count: { increment: 1 } },
    });
  } catch (error) {
    console.error(
      `Could not count ${event.metric}`,
      error instanceof Error ? error.name : error,
    );
  }
}
