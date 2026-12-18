import { describe, expect, it } from "vitest";
import {
  adminEmails,
  cleanEvent,
  isAdminEmail,
  lastDays,
  summarise,
  utcDay,
} from "../insights";

describe("cleanEvent", () => {
  it("counts public pages and groups every event page together", () => {
    expect(cleanEvent({ m: "page_view", k: "/" })).toEqual({
      metric: "page_view",
      key: "/",
    });
    expect(
      cleanEvent({ m: "page_view", k: "/e/layla-and-omar?invite=abc" }),
    ).toEqual({
      metric: "page_view",
      key: "/e/*",
    });
    expect(
      cleanEvent({ m: "page_view", k: "/e/layla/reply/TOKEN123" }),
    ).toEqual({ metric: "page_view", key: "/e/*" });
    expect(cleanEvent({ m: "page_view", k: "/Privacy#top" })).toEqual({
      metric: "page_view",
      key: "/privacy",
    });
  });

  it("ignores the dashboard, the API, other metrics and junk", () => {
    expect(cleanEvent({ m: "page_view", k: "/dashboard/events/1" })).toBeNull();
    expect(cleanEvent({ m: "page_view", k: "/api/track" })).toBeNull();
    expect(cleanEvent({ m: "reply_sent", k: "" })).toBeNull();
    expect(cleanEvent(null)).toBeNull();
    expect(cleanEvent("page_view")).toBeNull();
    expect(cleanEvent({ m: "page_view", k: 42 })).toEqual({
      metric: "page_view",
      key: "/",
    });
  });
});

describe("days and totals", () => {
  it("uses UTC days, oldest first", () => {
    const now = new Date("2026-12-19T01:30:00Z");
    expect(utcDay(now)).toBe("2026-12-19");
    expect(lastDays(3, now)).toEqual([
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ]);
  });

  it("adds up totals, days and top keys", () => {
    const sum = summarise([
      { day: "2026-12-18", metric: "page_view", key: "/", count: 3 },
      { day: "2026-12-19", metric: "page_view", key: "/e/*", count: 5 },
      { day: "2026-12-19", metric: "page_view", key: "/", count: 1 },
      { day: "2026-12-19", metric: "reply_sent", key: "", count: 2 },
    ]);
    expect(sum.total("page_view")).toBe(9);
    expect(sum.total("signup")).toBe(0);
    expect(sum.day("page_view", "2026-12-19")).toBe(6);
    expect(sum.day("page_view", "2026-12-01")).toBe(0);
    expect(sum.top("page_view")).toEqual([
      ["/e/*", 5],
      ["/", 4],
    ]);
    expect(sum.top("reply_sent")).toEqual([]);
  });
});

describe("admin emails", () => {
  it("reads a comma-separated list, ignoring case, spaces and junk", () => {
    expect(adminEmails(" Eyad@Example.com, ,nope, ops@example.com ")).toEqual([
      "eyad@example.com",
      "ops@example.com",
    ]);
    expect(isAdminEmail("EYAD@example.com", "eyad@example.com")).toBe(true);
    expect(isAdminEmail("guest@example.com", "eyad@example.com")).toBe(false);
    expect(isAdminEmail(null, "eyad@example.com")).toBe(false);
    expect(isAdminEmail("eyad@example.com", "")).toBe(false);
  });
});
