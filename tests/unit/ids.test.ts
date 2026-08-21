import { describe, expect, it } from "vitest";

import { isUlid, ulid, ulidTime } from "@/lib/ids";

describe("ulid", () => {
  it("is 26 Crockford base32 characters", () => {
    const id = ulid();
    expect(id).toHaveLength(26);
    expect(isUlid(id)).toBe(true);
    // Crockford omits I, L, O and U to avoid transcription errors.
    expect(id).not.toMatch(/[ILOU]/);
  });

  it("encodes the timestamp it was given", () => {
    const at = Date.UTC(2026, 7, 21, 12, 0, 0);
    expect(ulidTime(ulid(at))).toBe(at);
  });

  it("sorts lexicographically in time order", () => {
    const early = ulid(Date.UTC(2026, 0, 1));
    const late = ulid(Date.UTC(2026, 11, 31));
    expect([late, early].sort()).toEqual([early, late]);
  });

  it("does not collide across a tight loop", () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => ulid()));
    expect(ids.size).toBe(10_000);
  });

  it("rejects out-of-range timestamps", () => {
    expect(() => ulid(-1)).toThrow(RangeError);
    expect(() => ulid(Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });

  it("rejects non-ULIDs", () => {
    expect(isUlid("nope")).toBe(false);
    expect(isUlid("01JBXR8ILOU00000000000000")).toBe(false);
    expect(() => ulidTime("nope")).toThrow(TypeError);
  });
});
