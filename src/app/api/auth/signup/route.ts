import { NextResponse } from "next/server";
import { signupSchema } from "@/lib/accounts";
import { createUserSession } from "@/lib/auth";
import { bumpStat } from "@/lib/monitoring-store";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { consentFields } from "@/lib/privacy";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/validation";

const HOUR = 60 * 60 * 1000;

export async function POST(request: Request) {
  const limit = rateLimit(`signup:${clientIp(request)}`, 10, HOUR);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-ups from this network. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const parsed = await parseJson(request, signupSchema);
  if (!parsed.ok) return parsed.response;
  const { name, email, password, website } = parsed.data;
  // Only bots fill in the hidden field: answer as if it worked, create nothing.
  if (website) return NextResponse.json({ success: true }, { status: 201 });

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      {
        error: "An account with this email already exists. Try logging in.",
        field: "email",
      },
      { status: 409 },
    );
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      ...consentFields(),
    },
    select: { id: true },
  });
  await createUserSession(user.id);
  await bumpStat({ metric: "signup", key: "" });
  return NextResponse.json({ success: true }, { status: 201 });
}
