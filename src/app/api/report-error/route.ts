import { NextResponse } from "next/server";
import { recordError } from "@/lib/monitoring-store";
import { cleanReport, isBot } from "@/lib/monitoring";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const MINUTE = 60_000;

/**
 * POST /api/report-error: an error from a visitor's browser. Cleaned before it is stored
 * (emails, numbers and tokens masked, query strings dropped). Always answers 204, so a page
 * can't learn anything from it.
 */
export async function POST(request: Request) {
  const done = new NextResponse(null, { status: 204 });
  if (isBot(request.headers.get("user-agent"))) return done;
  if (!rateLimit(`report-error:${clientIp(request)}`, 20, MINUTE).ok)
    return done;

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return done;
  }
  const report = cleanReport({ ...(body as object), source: "browser" });
  if (report) await recordError(report);
  return done;
}
