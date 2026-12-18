import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/health: is the app up and can it reach its database? For uptime monitors. */
export async function GET() {
  const started = Date.now();
  let db: "ok" | "down" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "down";
  }
  return NextResponse.json(
    {
      ok: db === "ok",
      db,
      ms: Date.now() - started,
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    },
    {
      status: db === "ok" ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
