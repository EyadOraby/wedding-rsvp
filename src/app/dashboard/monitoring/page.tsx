import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResolveErrorButton } from "@/components/app/ResolveErrorButton";
import { APP_NAME } from "@/config/app";
import { requireUserPage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdminEmail, lastDays, summarise } from "@/lib/insights";

export const metadata: Metadata = { title: `Monitoring · ${APP_NAME}` };
export const dynamic = "force-dynamic";

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

/**
 * The operator's view (ADMIN_EMAILS only; everyone else gets a 404): errors from browsers and
 * the server, and daily counts with nothing about visitors.
 */
export default async function MonitoringPage() {
  const user = await requireUserPage("/dashboard/monitoring");
  if (!isAdminEmail(user.email)) notFound();

  const days = lastDays(30);
  const [open, fixed, stats] = await Promise.all([
    prisma.errorLog.findMany({
      where: { resolved: false },
      orderBy: { lastSeen: "desc" },
      take: 50,
    }),
    prisma.errorLog.findMany({
      where: { resolved: true },
      orderBy: { lastSeen: "desc" },
      take: 10,
    }),
    prisma.dailyStat.findMany({ where: { day: { gte: days[0] } } }),
  ]);
  const sum = summarise(stats);
  const peak = Math.max(1, ...days.map((d) => sum.day("page_view", d)));

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link
        href="/dashboard"
        className="text-sm text-stone-600 hover:text-stone-900"
      >
        ← Your events
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Monitoring</h1>
      <p className="mt-1 text-sm text-stone-600">
        Last 30 days. Counts have no cookies and nothing about visitors; error
        messages are stored with emails, numbers and tokens masked.
      </p>

      <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="Counts">
        {[
          ["Page views", sum.total("page_view")],
          ["Replies sent", sum.total("reply_sent")],
          ["New accounts", sum.total("signup")],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-stone-200 bg-white p-4"
          >
            <p className="text-sm text-stone-600">{label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </section>

      <section
        className="mt-6 rounded-xl border border-stone-200 bg-white p-4"
        aria-labelledby="views-per-day"
      >
        <h2 id="views-per-day" className="text-sm font-medium">
          Page views per day
        </h2>
        <div className="mt-3 flex h-24 items-end gap-1">
          {days.map((d) => {
            const n = sum.day("page_view", d);
            return (
              <div
                key={d}
                title={`${d}: ${n}`}
                className="flex-1 rounded-t bg-stone-800"
                style={{
                  height: `${Math.max(2, (n / peak) * 100)}%`,
                  opacity: n ? 1 : 0.15,
                }}
              />
            );
          })}
        </div>
        {sum.top("page_view").length > 0 && (
          <ul className="mt-4 grid gap-1 text-sm sm:grid-cols-2">
            {sum.top("page_view").map(([path, n]) => (
              <li
                key={path}
                className="flex justify-between gap-3 border-b border-stone-100 py-1"
              >
                <span className="truncate font-mono text-xs">{path}</span>
                <span className="tabular-nums text-stone-600">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-labelledby="open-errors">
        <h2 id="open-errors" className="text-lg font-semibold">
          Open errors ({open.length})
        </h2>
        {open.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">No open errors.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {open.map((e) => (
              <li
                key={e.id}
                className="rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{e.message}</p>
                    <p className="mt-1 text-xs text-stone-600">
                      {e.source === "server" ? "Server" : "Browser"} · {e.count}{" "}
                      time{e.count === 1 ? "" : "s"} · last{" "}
                      {when.format(e.lastSeen)}
                      {e.path ? ` · ${e.path}` : ""}
                      {e.place ? ` · ${e.place}` : ""}
                      {e.digest ? ` · ref ${e.digest}` : ""}
                    </p>
                  </div>
                  <ResolveErrorButton id={e.id} resolved={false} />
                </div>
                {e.stack && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-stone-600">
                      Stack
                    </summary>
                    <pre className="mt-2 overflow-x-auto rounded bg-stone-50 p-2 text-xs">
                      {e.stack}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {fixed.length > 0 && (
        <section className="mt-8" aria-labelledby="fixed-errors">
          <h2 id="fixed-errors" className="text-lg font-semibold">
            Recently fixed
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {fixed.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <span className="min-w-0 truncate text-stone-600">
                  {e.message}
                </span>
                <ResolveErrorButton id={e.id} resolved />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
