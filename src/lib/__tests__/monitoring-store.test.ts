import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  errorLog: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  dailyStat: { upsert: vi.fn() },
}));
const sent = vi.hoisted(() => ({
  emails: [] as { to: string; subject: string }[],
}));
vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/email", () => ({
  sendLater: (emails: { to: string; subject: string }[]) =>
    sent.emails.push(...emails),
}));

const { bumpStat, recordError } = await import("../monitoring-store");

const report = {
  source: "server" as const,
  message: "Database timeout",
  path: "/e/*",
};

beforeEach(() => {
  vi.resetAllMocks();
  sent.emails = [];
  vi.stubEnv("ADMIN_EMAILS", "eyad@example.com");
  vi.stubEnv("ALERT_EMAIL", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://rsvp.example");
});

describe("recordError", () => {
  it("stores a new error and emails the operator once", async () => {
    prisma.errorLog.findUnique.mockResolvedValue(null);
    await recordError(report, 1_000);
    expect(prisma.errorLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: "server",
        message: "Database timeout",
        count: 1,
      }),
    });
    expect(sent.emails).toEqual([
      expect.objectContaining({
        to: "eyad@example.com",
        subject: "New error on RSVP Studio: Database timeout",
      }),
    ]);
  });

  it("adds repeats within a few seconds to the next write instead of writing each one", async () => {
    prisma.errorLog.findUnique.mockResolvedValue(null);
    await recordError({ ...report, message: "Burst" }, 10_000);
    await recordError({ ...report, message: "Burst" }, 11_000);
    await recordError({ ...report, message: "Burst" }, 12_000);
    expect(prisma.errorLog.create).toHaveBeenCalledTimes(1);
    prisma.errorLog.findUnique.mockResolvedValue({
      id: "e1",
      resolved: false,
      path: null,
      digest: null,
    });
    await recordError({ ...report, message: "Burst" }, 20_000);
    expect(prisma.errorLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ count: { increment: 3 } }),
      }),
    );
    expect(sent.emails).toHaveLength(1);
  });

  it("emails again only when an error ticked fixed comes back", async () => {
    prisma.errorLog.findUnique.mockResolvedValue({
      id: "e2",
      resolved: true,
      path: "/",
      digest: null,
    });
    vi.stubEnv("ALERT_EMAIL", "alerts@example.com");
    await recordError({ ...report, message: "Came back" }, 30_000);
    expect(prisma.errorLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ resolved: false }),
      }),
    );
    expect(sent.emails[0]).toMatchObject({
      to: "alerts@example.com",
      subject: "An error came back: Came back",
    });
  });

  it("sends nothing when no one is set to receive alerts, and never throws", async () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    prisma.errorLog.findUnique.mockResolvedValue(null);
    await recordError({ ...report, message: "Quiet" }, 40_000);
    expect(sent.emails).toEqual([]);
    prisma.errorLog.findUnique.mockRejectedValue(new Error("db down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      recordError({ ...report, message: "Down" }, 50_000),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});

describe("bumpStat", () => {
  it("adds one to today's row for the metric and key", async () => {
    await bumpStat(
      { metric: "page_view", key: "/e/*" },
      new Date("2026-12-19T09:00:00Z"),
    );
    expect(prisma.dailyStat.upsert).toHaveBeenCalledWith({
      where: { slot: "2026-12-19|page_view|/e/*" },
      create: {
        slot: "2026-12-19|page_view|/e/*",
        day: "2026-12-19",
        metric: "page_view",
        key: "/e/*",
        count: 1,
      },
      update: { count: { increment: 1 } },
    });
  });

  it("never throws", async () => {
    prisma.dailyStat.upsert.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      bumpStat({ metric: "signup", key: "" }),
    ).resolves.toBeUndefined();
  });
});
