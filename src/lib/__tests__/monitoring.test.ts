import assert from "node:assert/strict";
import { test } from "vitest";

import {
  cleanPath,
  cleanReport,
  fingerprint,
  isBot,
  scrub,
} from "../monitoring";

test("masks emails, phone numbers and long tokens", () => {
  assert.equal(scrub("failed for ahmed.ali+x@mail.com"), "failed for [email]");
  assert.equal(scrub("call +20 100 123 4567 now"), "call [number] now");
  assert.equal(
    scrub("token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9abc"),
    "token [token]",
  );
});

test("drops the query string and hash from paths", () => {
  assert.equal(cleanPath("/find-order?email=a@b.co&id=7#top"), "/find-order");
  assert.equal(cleanPath(42), "");
});

test("keeps real errors and drops empty ones and extension noise", () => {
  const report = cleanReport({
    message: "x is undefined",
    stack: "at Foo (https://shop/_next/a.js:1:2)",
    path: "/shop?q=1",
  });
  assert.equal(report?.source, "browser");
  assert.equal(report?.path, "/shop");
  assert.equal(cleanReport({ message: "   " }), null);
  assert.equal(
    cleanReport({
      message: "boom",
      stack: "at x (chrome-extension://abc/c.js:1:1)",
    }),
    null,
  );
  assert.equal(
    cleanReport({
      message: "ResizeObserver loop completed with undelivered notifications.",
    }),
    null,
  );
  assert.equal(cleanReport("nope"), null);
});

test("cuts long messages", () => {
  const length =
    cleanReport({ message: "error ".repeat(200) })?.message.length ?? 0;
  assert.ok(length > 290 && length <= 300);
});

test("gives repeats of one error the same fingerprint", () => {
  const a = fingerprint({
    source: "server",
    message: "Order 1234 not found",
    stack: "Error\n    at load (/app/orders.js:10:5)",
  });
  const b = fingerprint({
    source: "server",
    message: "Order 98 not found",
    stack: "Error\n    at load (/app/orders.js:12:9)",
  });
  const c = fingerprint({
    source: "server",
    message: "Cart is empty",
    stack: "Error\n    at load (/app/orders.js:10:5)",
  });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(
    a,
    fingerprint({
      source: "browser",
      message: "Order 1234 not found",
      stack: "Error\n    at load (/app/orders.js:10:5)",
    }),
  );
});

test("spots crawlers and empty user agents", () => {
  assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(isBot(""), true);
  assert.equal(
    isBot(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    ),
    false,
  );
});

test("writes an alert for a new error and for one that came back", async () => {
  const { errorAlert } = await import("../monitoring");
  const report = {
    source: "server" as const,
    message: "Cannot read properties of undefined",
    path: "/shop",
  };
  const fresh = errorAlert(
    report,
    "new",
    "https://shop.example/admin/collections/error-logs/7",
  );
  assert.equal(
    fresh.subject,
    "New error on RSVP Studio: Cannot read properties of undefined",
  );
  assert.match(fresh.text, /happened on the server/);
  assert.match(fresh.text, /Page: \/shop/);
  assert.match(fresh.text, /error-logs\/7/);
  assert.doesNotMatch(fresh.text, /Where:/);

  const back = errorAlert(
    { ...report, source: "browser", message: "x".repeat(100) },
    "back",
    "https://shop.example",
  );
  assert.ok(back.subject.startsWith("An error came back: "));
  assert.ok(back.subject.length <= "An error came back: ".length + 68);
  assert.match(back.text, /marked fixed happened again in a visitor's browser/);
});
