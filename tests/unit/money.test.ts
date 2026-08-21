import { describe, expect, it } from "vitest";

import {
  centsToDecimal,
  decimalToCents,
  formatMoney,
  formatMoneyCompact,
  minorUnitExponent,
  parseMoneyToCents,
} from "@/lib/money";

/** Normalise the various Unicode spaces Intl emits so assertions stay readable. */
const norm = (s: string) => s.replace(/[   ]/g, " ");

describe("formatMoney", () => {
  it("renders Slovak amounts as `1 234,56 €` (PLAN.md §11)", () => {
    expect(norm(formatMoney(123456, "EUR", "sk"))).toBe("1 234,56 €");
  });

  it("renders English amounts with a leading symbol", () => {
    expect(norm(formatMoney(123456, "EUR", "en"))).toBe("€1,234.56");
  });

  it("keeps the minus sign on negative amounts", () => {
    expect(norm(formatMoney(-500, "EUR", "sk"))).toBe("-5,00 €");
  });

  it("can force a sign for deltas", () => {
    expect(norm(formatMoney(500, "EUR", "en", { signDisplay: "always" }))).toBe(
      "+€5.00",
    );
  });

  it("handles zero-decimal currencies", () => {
    // 1234 minor units of JPY is ¥1,234, not ¥12.34.
    expect(minorUnitExponent("JPY")).toBe(0);
    expect(norm(formatMoney(1234, "JPY", "en"))).toMatch(/¥1,234$/);
    expect(norm(formatMoney(1234, "JPY", "en"))).not.toMatch(/\./);
  });

  it("formats compactly for chart axes", () => {
    expect(norm(formatMoneyCompact(1_234_500, "EUR", "en"))).toMatch(/12\.3k/i);
    expect(norm(formatMoneyCompact(1_234_500, "EUR", "sk"))).toMatch(/12,3/);
  });
});

describe("parseMoneyToCents", () => {
  it("parses a plain decimal", () => {
    expect(parseMoneyToCents("12.34")).toBe(1234);
  });

  it("parses the Slovak comma decimal", () => {
    expect(parseMoneyToCents("12,34")).toBe(1234);
  });

  it("parses Slovak grouping with a space and comma decimal", () => {
    expect(parseMoneyToCents("1 234,56")).toBe(123456);
    expect(parseMoneyToCents("1 234,56")).toBe(123456);
  });

  it("parses English grouping with comma and dot decimal", () => {
    expect(parseMoneyToCents("1,234.56")).toBe(123456);
  });

  it("treats a lone separator before three digits as grouping", () => {
    expect(parseMoneyToCents("1,234")).toBe(123400);
    expect(parseMoneyToCents("1.234")).toBe(123400);
  });

  it("treats a lone separator before one or two digits as a decimal", () => {
    expect(parseMoneyToCents("1,5")).toBe(150);
    expect(parseMoneyToCents("1.5")).toBe(150);
  });

  it("strips currency symbols and stray letters", () => {
    expect(parseMoneyToCents("€ 12,34")).toBe(1234);
    expect(parseMoneyToCents("12,34 EUR")).toBe(1234);
  });

  it("handles negatives", () => {
    expect(parseMoneyToCents("-12,34")).toBe(-1234);
  });

  it("rounds to the currency's precision, half up on the magnitude", () => {
    // 4+ fraction digits are unambiguously a decimal, so these exercise the
    // rounding path without tripping the grouping heuristic above.
    expect(parseMoneyToCents("12,3450")).toBe(1235);
    expect(parseMoneyToCents("12,3449")).toBe(1234);
    expect(parseMoneyToCents("-12,3450")).toBe(-1235);
    // Both separators present: the last one wins as the decimal.
    expect(parseMoneyToCents("1.234,567")).toBe(123457);
    expect(parseMoneyToCents("1,234.567")).toBe(123457);
  });

  it("rejects junk", () => {
    expect(parseMoneyToCents("")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("--")).toBeNull();
  });

  it("round-trips through formatMoney for Slovak input", () => {
    const cents = parseMoneyToCents("1 234,56");
    expect(cents).not.toBeNull();
    expect(norm(formatMoney(cents!, "EUR", "sk"))).toBe("1 234,56 €");
  });
});

describe("decimal conversion", () => {
  it("converts both directions", () => {
    expect(centsToDecimal(123456)).toBe(1234.56);
    expect(decimalToCents(1234.56)).toBe(123456);
  });

  it("is exact once amounts are in cents", () => {
    // 0.1 + 0.2 in cents is exact; that is the whole point of integer money.
    expect(decimalToCents(0.1) + decimalToCents(0.2)).toBe(30);
    expect(0.1 + 0.2).not.toBe(0.3); // ...unlike the float it came from
  });

  it("parses strings rather than routing through a float, and it matters", () => {
    // 1.005 is stored as 1.00499999999999989 in binary64, so the float path
    // rounds it down. The string parser sees the digits and rounds up. This is
    // why every amount entering the system goes through parseMoneyToCents.
    expect(decimalToCents(1.005)).toBe(100);
    expect(parseMoneyToCents("1.0050")).toBe(101);
  });
});
