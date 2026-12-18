import { NextResponse } from "next/server";
import { cleanEvent } from "@/lib/insights";
import { isBot } from "@/lib/monitoring";
import { bumpStat } from "@/lib/monitoring-store";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const MINUTE = 60_000;

/**
 * POST /api/track: a page view, counted per day with no cookies and nothing about the visitor.
 * Browsers that ask not to be tracked (Do Not Track, Global Privacy Control) are not counted.
 */
export async function POST(request: Request) {
  const done = new NextResponse(null, { status: 204 });
  const headers = request.headers;
  if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1") return done;
  if (isBot(headers.get("user-agent"))) return done;
  if (!rateLimit(`track:${clientIp(request)}`, 60, MINUTE).ok) return done;

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return done;
  }
  const event = cleanEvent(body);
  if (event) await bumpStat(event);
  return done;
}
