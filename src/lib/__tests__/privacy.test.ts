import { describe, expect, it } from "vitest";
import {
  PRIVACY_NOTICE,
  PRIVACY_VERSION,
  acceptsCurrentNotice,
  consentFields,
  privacyNoticeHash,
} from "../privacy";

describe("privacy notice", () => {
  it("accepts only the current version", () => {
    expect(acceptsCurrentNotice(PRIVACY_VERSION)).toBe(true);
    for (const value of [undefined, null, "", true, "yes", "2000-01-01"]) {
      expect(acceptsCurrentNotice(value)).toBe(false);
    }
  });

  it("stores the version, the time and a stable sha256 of the text", () => {
    const now = new Date("2026-12-07T10:00:00Z");
    expect(consentFields(now)).toEqual({
      consentVersion: PRIVACY_VERSION,
      consentAt: now,
      consentHash: privacyNoticeHash(),
    });
    expect(privacyNoticeHash()).toMatch(/^[0-9a-f]{64}$/);
    expect(privacyNoticeHash()).toBe(privacyNoticeHash());
  });

  it("has no empty section", () => {
    for (const s of PRIVACY_NOTICE.sections) {
      expect(s.heading.trim()).not.toBe("");
      expect(s.text.trim()).not.toBe("");
    }
  });
});
