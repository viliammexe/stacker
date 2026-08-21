import { describe, expect, it } from "vitest";

import {
  categorize,
  categorizeAll,
  normalizeForMatch,
  ruleMatches,
  type EvaluableRule,
} from "@/lib/categorization/rules";
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from "@/lib/categorization/defaults";

const rule = (over: Partial<EvaluableRule> = {}): EvaluableRule => ({
  id: "r1",
  priority: 100,
  matchField: "description",
  matchOp: "contains",
  matchValue: "TESCO",
  actionCategoryId: "cat_groceries",
  isActive: true,
  ...over,
});

describe("normalizeForMatch", () => {
  it("casefolds and strips Slovak diacritics", () => {
    expect(normalizeForMatch("LEKÁREŇ")).toBe("lekaren");
    expect(normalizeForMatch("Potraviny Ľubica")).toBe("potraviny lubica");
    expect(normalizeForMatch("  Žilina  ")).toBe("zilina");
  });
});

describe("ruleMatches", () => {
  it("matches case- and accent-insensitively", () => {
    expect(ruleMatches(rule(), { description: "tesco stores sk", amountCents: -100 })).toBe(true);
    expect(
      ruleMatches(rule({ matchValue: "lekáreň" }), {
        description: "LEKAREN DR MAX",
        amountCents: -100,
      }),
    ).toBe(true);
  });

  it("does not match an unrelated description", () => {
    expect(ruleMatches(rule(), { description: "LIDL", amountCents: -100 })).toBe(false);
  });

  it("handles equals", () => {
    const r = rule({ matchOp: "equals", matchValue: "Netflix" });
    expect(ruleMatches(r, { description: "NETFLIX", amountCents: -1000 })).toBe(true);
    expect(ruleMatches(r, { description: "NETFLIX.COM", amountCents: -1000 })).toBe(false);
  });

  it("handles regex", () => {
    const r = rule({ matchOp: "regex", matchValue: "^bolt( food)?$" });
    expect(ruleMatches(r, { description: "BOLT", amountCents: -500 })).toBe(true);
    expect(ruleMatches(r, { description: "Bolt Food", amountCents: -500 })).toBe(true);
    expect(ruleMatches(r, { description: "BOLTON", amountCents: -500 })).toBe(false);
  });

  it("treats an invalid regex as no-match instead of throwing", () => {
    const r = rule({ matchOp: "regex", matchValue: "([unclosed" });
    expect(() => ruleMatches(r, { description: "anything", amountCents: -1 })).not.toThrow();
    expect(ruleMatches(r, { description: "anything", amountCents: -1 })).toBe(false);
  });

  it("compares amounts by magnitude, so expenses behave intuitively", () => {
    const gt = rule({ matchField: "amount", matchOp: "gt", matchValue: "10000" });
    // −€150 is "more than €100" for a person writing this rule.
    expect(ruleMatches(gt, { amountCents: -15_000 })).toBe(true);
    expect(ruleMatches(gt, { amountCents: -5_000 })).toBe(false);

    const lt = rule({ matchField: "amount", matchOp: "lt", matchValue: "1000" });
    expect(ruleMatches(lt, { amountCents: -500 })).toBe(true);
  });

  it("does not match when the field is missing", () => {
    expect(ruleMatches(rule({ matchField: "merchant" }), { amountCents: -100 })).toBe(false);
  });

  it("never matches on an empty needle", () => {
    expect(ruleMatches(rule({ matchValue: "   " }), { description: "x", amountCents: -1 })).toBe(false);
  });
});

describe("categorize", () => {
  it("returns the first match by priority, not by array order", () => {
    const result = categorize(
      { description: "TESCO STORES", amountCents: -2500 },
      [
        rule({ id: "late", priority: 50, matchValue: "TESCO", actionCategoryId: "cat_b" }),
        rule({ id: "early", priority: 10, matchValue: "TESCO", actionCategoryId: "cat_a" }),
      ],
    );
    expect(result).toBe("cat_a");
  });

  it("skips inactive rules", () => {
    expect(
      categorize({ description: "TESCO", amountCents: -100 }, [
        rule({ isActive: false }),
      ]),
    ).toBeNull();
  });

  it("returns null when nothing matches, leaving it for the review queue", () => {
    expect(
      categorize({ description: "SOME LOCAL SHOP", amountCents: -100 }, [rule()]),
    ).toBeNull();
  });

  it("is deterministic when two rules share a priority", () => {
    const rules = [
      rule({ id: "bbb", priority: 10, actionCategoryId: "cat_b" }),
      rule({ id: "aaa", priority: 10, actionCategoryId: "cat_a" }),
    ];
    expect(categorize({ description: "TESCO", amountCents: -1 }, rules)).toBe("cat_a");
    expect(categorize({ description: "TESCO", amountCents: -1 }, [...rules].reverse())).toBe(
      "cat_a",
    );
  });

  it("categorizes a batch in input order", () => {
    const out = categorizeAll(
      [
        { description: "TESCO", amountCents: -2000 },
        { description: "UNKNOWN", amountCents: -300 },
      ],
      [rule()],
    );
    expect(out.map((t) => t.categoryId)).toEqual(["cat_groceries", null]);
  });
});

describe("default seed", () => {
  it("every rule points at a category that exists", () => {
    const slugs = new Set(DEFAULT_CATEGORIES.map((c) => c.slug));
    const orphans = DEFAULT_RULES.filter((r) => !slugs.has(r.categorySlug));
    expect(orphans).toEqual([]);
  });

  it("has unique category slugs", () => {
    const slugs = DEFAULT_CATEGORIES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("has unique rule priorities, so ordering is unambiguous", () => {
    const priorities = DEFAULT_RULES.map((r) => r.priority);
    expect(new Set(priorities).size).toBe(priorities.length);
  });

  it("categorizes realistic Slovak statement lines", () => {
    // Slugs stand in for the ULIDs assigned at seed time.
    const rules: EvaluableRule[] = DEFAULT_RULES.map((r, i) => ({
      id: `r${i}`,
      priority: r.priority,
      matchField: r.matchField,
      matchOp: r.matchOp,
      matchValue: r.matchValue,
      actionCategoryId: r.categorySlug,
      isActive: true,
    }));

    const cases: [string, number, string | null][] = [
      ["TESCO STORES SR A.S. BRATISLAVA", -4235, "groceries"],
      ["Lidl  Slovenska republika", -1899, "groceries"],
      ["BILLA 5432 KOSICE", -2210, "groceries"],
      ["SPOTIFY P0A1B2C3", -799, "subscriptions"],
      ["NETFLIX.COM", -1299, "subscriptions"],
      ["SPP - platba za plyn", -6500, "utilities"],
      ["ORANGE SLOVENSKO A.S.", -2400, "utilities"],
      ["BOLT.EU/O/2508", -690, "transport"],
      ["SLOVNAFT CS BRATISLAVA", -5500, "transport"],
      ["WOLT SLOVAKIA", -1450, "eating-out"],
      ["DR.MAX LEKAREN", -1230, "health"],
      ["ALZA.SK", -8990, "shopping"],
      ["MZDA 08/2026", 210_000, "salary"],
      ["Platba kartou - neznamy obchodnik", -1500, null],
    ];

    for (const [description, amountCents, expected] of cases) {
      expect(categorize({ description, amountCents }, rules), description).toBe(expected);
    }
  });
});
