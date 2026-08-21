import { describe, expect, it } from "vitest";

import {
  computeForecast,
  daysUntilBreach,
  detectRecurringIncome,
  expandBillsIntoOccurrences,
  projectIncome,
  spendableBalance,
} from "@/lib/forecast/engine";
import { computeSafeToSpend } from "@/lib/forecast/safe-to-spend";
import type {
  ForecastAccount,
  ForecastBill,
  IncomeObservation,
} from "@/lib/forecast/types";

/**
 * PLAN.md §12.5: these tests are non-negotiable. The forecast is the number a
 * person decides real spending on, so every case below is one where being
 * quietly wrong would cost them money.
 */

const account = (over: Partial<ForecastAccount> = {}): ForecastAccount => ({
  id: "acc_1",
  name: "Checking",
  kind: "checking",
  currency: "EUR",
  balanceCents: 100_000, // €1000
  isArchived: false,
  ...over,
});

const bill = (over: Partial<ForecastBill> = {}): ForecastBill => ({
  id: "bill_1",
  name: "Rent",
  amountCents: 50_000,
  currency: "EUR",
  cadence: "monthly",
  nextDue: "2026-09-01",
  status: "active",
  autopay: false,
  ...over,
});

describe("spendableBalance", () => {
  it("sums cash-like accounts", () => {
    expect(
      spendableBalance([
        account({ id: "a", balanceCents: 100_000 }),
        account({ id: "b", kind: "savings", balanceCents: 250_000 }),
        account({ id: "c", kind: "cash", balanceCents: 5_000 }),
      ]),
    ).toBe(355_000);
  });

  it("excludes credit cards — a card balance is debt, not cash", () => {
    expect(
      spendableBalance([
        account({ id: "a", balanceCents: 100_000 }),
        account({ id: "b", kind: "credit_card", balanceCents: -40_000 }),
      ]),
    ).toBe(100_000);
  });

  it("excludes investment accounts and archived accounts", () => {
    expect(
      spendableBalance([
        account({ id: "a", balanceCents: 100_000 }),
        account({ id: "b", kind: "investment", balanceCents: 900_000 }),
        account({ id: "c", balanceCents: 70_000, isArchived: true }),
      ]),
    ).toBe(100_000);
  });
});

describe("expandBillsIntoOccurrences", () => {
  it("projects a monthly bill across the horizon", () => {
    const events = expandBillsIntoOccurrences(
      [bill({ nextDue: "2026-09-01" })],
      "2026-08-21",
      "2026-11-21",
    );
    expect(events.map((e) => e.date)).toEqual([
      "2026-09-01",
      "2026-10-01",
      "2026-11-01",
    ]);
  });

  it("emits bills as negative amounts regardless of how they are stored", () => {
    const events = expandBillsIntoOccurrences(
      [bill({ amountCents: 50_000 }), bill({ id: "b2", amountCents: -25_000 })],
      "2026-08-21",
      "2026-09-30",
    );
    expect(events.every((e) => e.amountCents < 0)).toBe(true);
  });

  it("clamps a day-31 bill into short months without drifting", () => {
    const events = expandBillsIntoOccurrences(
      [bill({ nextDue: "2026-01-31" })],
      "2026-01-01",
      "2026-05-01",
    );
    expect(events.map((e) => e.date)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31", // back to the 31st — clamping must not stick
      "2026-04-30",
    ]);
  });

  it("handles a leap February", () => {
    const events = expandBillsIntoOccurrences(
      [bill({ nextDue: "2028-01-31" })],
      "2028-01-01",
      "2028-03-01",
    );
    expect(events.map((e) => e.date)).toEqual(["2028-01-31", "2028-02-29"]);
  });

  it("projects quarterly and yearly cadences", () => {
    expect(
      expandBillsIntoOccurrences(
        [bill({ cadence: "quarterly", nextDue: "2026-09-15" })],
        "2026-08-21",
        "2027-08-21",
      ).map((e) => e.date),
    ).toEqual(["2026-09-15", "2026-12-15", "2027-03-15", "2027-06-15"]);

    expect(
      expandBillsIntoOccurrences(
        [bill({ cadence: "yearly", nextDue: "2026-09-15" })],
        "2026-08-21",
        "2027-08-21",
      ).map((e) => e.date),
    ).toEqual(["2026-09-15"]);
  });

  it("emits a one-off bill exactly once, and only inside the window", () => {
    expect(
      expandBillsIntoOccurrences(
        [bill({ cadence: "once", nextDue: "2026-09-10" })],
        "2026-08-21",
        "2026-12-21",
      ),
    ).toHaveLength(1);

    expect(
      expandBillsIntoOccurrences(
        [bill({ cadence: "once", nextDue: "2027-01-10" })],
        "2026-08-21",
        "2026-09-21",
      ),
    ).toHaveLength(0);
  });

  it("still counts an overdue bill whose date falls in the window", () => {
    const events = expandBillsIntoOccurrences(
      [bill({ nextDue: "2026-08-25" })],
      "2026-08-21",
      "2026-09-30",
    );
    expect(events.map((e) => e.date)).toEqual(["2026-08-25", "2026-09-25"]);
  });

  it("skips occurrences before the window rather than piling them on day one", () => {
    // Balance already reflects the past, so a June bill must not be re-charged.
    const events = expandBillsIntoOccurrences(
      [bill({ nextDue: "2026-06-01" })],
      "2026-08-21",
      "2026-09-30",
    );
    expect(events.map((e) => e.date)).toEqual(["2026-09-01"]);
  });

  it("ignores paused and archived bills", () => {
    expect(
      expandBillsIntoOccurrences(
        [
          bill({ id: "p", status: "paused" }),
          bill({ id: "a", status: "archived" }),
        ],
        "2026-08-21",
        "2026-12-21",
      ),
    ).toHaveLength(0);
  });

  it("includes a bill due on the closing boundary", () => {
    expect(
      expandBillsIntoOccurrences(
        [bill({ cadence: "once", nextDue: "2026-09-20" })],
        "2026-08-21",
        "2026-09-20",
      ),
    ).toHaveLength(1);
  });
});

describe("detectRecurringIncome", () => {
  const salary = (postedOn: string, amountCents = 200_000): IncomeObservation => ({
    postedOn,
    amountCents,
    description: "ACME s.r.o. mzda",
  });

  it("finds a monthly salary landing on the same day", () => {
    const income = detectRecurringIncome([
      salary("2026-06-15"),
      salary("2026-07-15"),
      salary("2026-08-15"),
    ]);
    expect(income).not.toBeNull();
    expect(income!.dayOfMonth).toBe(15);
    expect(income!.amountCents).toBe(200_000);
    expect(income!.confidence).toBe("high");
  });

  it("tolerates a payday sliding a few days", () => {
    const income = detectRecurringIncome([
      salary("2026-06-15"),
      salary("2026-07-13"),
      salary("2026-08-17"),
    ]);
    expect(income).not.toBeNull();
    expect(income!.occurrences).toBe(3);
  });

  it("uses the median so a bonus month does not raise the baseline", () => {
    const income = detectRecurringIncome([
      salary("2026-06-15", 200_000),
      salary("2026-07-15", 800_000), // 13th salary
      salary("2026-08-15", 200_000),
    ]);
    expect(income!.amountCents).toBe(200_000);
  });

  it("returns null on a single observation — one payment is not a pattern", () => {
    expect(detectRecurringIncome([salary("2026-08-15")])).toBeNull();
  });

  it("flags two observations as low confidence", () => {
    const income = detectRecurringIncome([salary("2026-07-15"), salary("2026-08-15")]);
    expect(income!.confidence).toBe("low");
  });

  it("ignores trivial credits like interest", () => {
    expect(
      detectRecurringIncome([
        { postedOn: "2026-06-30", amountCents: 12 },
        { postedOn: "2026-07-31", amountCents: 14 },
        { postedOn: "2026-08-31", amountCents: 11 },
      ]),
    ).toBeNull();
  });

  it("does not treat two payments in one month as a recurring pattern", () => {
    expect(
      detectRecurringIncome([salary("2026-08-15"), salary("2026-08-16")]),
    ).toBeNull();
  });

  it("returns null when there is no history at all", () => {
    expect(detectRecurringIncome([])).toBeNull();
  });
});

describe("projectIncome", () => {
  it("projects a payday forward, clamping into short months", () => {
    const income = {
      amountCents: 200_000,
      dayOfMonth: 31,
      label: "mzda",
      confidence: "high" as const,
      occurrences: 3,
    };
    expect(projectIncome(income, "2026-01-01", "2026-04-15").map((e) => e.date)).toEqual(
      ["2026-01-31", "2026-02-28", "2026-03-31"],
    );
  });

  it("returns nothing when no pattern was detected", () => {
    expect(projectIncome(null, "2026-01-01", "2026-12-31")).toEqual([]);
  });
});

describe("computeForecast", () => {
  const base = {
    today: "2026-08-21",
    horizonDays: 30,
    bufferCents: 20_000,
    currency: "EUR",
    incomeHistory: [] as IncomeObservation[],
  };

  it("returns an inclusive series: a 30-day horizon is 31 daily balances", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account()],
      bills: [],
    });
    expect(forecast.dailyBalances).toHaveLength(31);
    expect(forecast.dailyBalances[0]!.date).toBe("2026-08-21");
    expect(forecast.dailyBalances.at(-1)!.date).toBe("2026-09-20");
  });

  it("holds the balance flat when nothing is scheduled", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [],
    });
    expect(new Set(forecast.dailyBalances.map((d) => d.balanceCents))).toEqual(
      new Set([100_000]),
    );
  });

  it("dips on the bill's due date, not before or after", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-01", amountCents: 50_000 })],
    });
    const on = (date: string) =>
      forecast.dailyBalances.find((d) => d.date === date)!.balanceCents;

    expect(on("2026-08-31")).toBe(100_000);
    expect(on("2026-09-01")).toBe(50_000);
    expect(on("2026-09-02")).toBe(50_000);
  });

  it("aggregates several accounts into one starting balance", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [
        account({ id: "a", balanceCents: 100_000 }),
        account({ id: "b", kind: "savings", balanceCents: 250_000 }),
      ],
      bills: [],
    });
    expect(forecast.currentBalanceCents).toBe(350_000);
  });

  it("adds a mid-horizon paycheck", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account({ balanceCents: 30_000 })],
      bills: [],
      incomeHistory: [
        { postedOn: "2026-06-15", amountCents: 200_000, description: "mzda" },
        { postedOn: "2026-07-15", amountCents: 200_000, description: "mzda" },
        { postedOn: "2026-08-15", amountCents: 200_000, description: "mzda" },
      ],
    });
    const on = (date: string) =>
      forecast.dailyBalances.find((d) => d.date === date)!.balanceCents;

    expect(on("2026-09-14")).toBe(30_000);
    expect(on("2026-09-15")).toBe(230_000);
    expect(forecast.detectedIncome?.dayOfMonth).toBe(15);
  });

  it("reports the minimum and the date it occurs", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [
        bill({ id: "b1", cadence: "once", nextDue: "2026-09-01", amountCents: 60_000 }),
        bill({ id: "b2", cadence: "once", nextDue: "2026-09-10", amountCents: 30_000 }),
      ],
    });
    expect(forecast.minBalanceCents).toBe(10_000);
    expect(forecast.minBalanceDate).toBe("2026-09-10");
  });

  it("flags every day the balance sits under the buffer", () => {
    const forecast = computeForecast({
      ...base,
      bufferCents: 20_000,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [
        bill({ cadence: "once", nextDue: "2026-09-01", amountCents: 90_000 }),
      ],
    });
    expect(forecast.firstBreachDate).toBe("2026-09-01");
    expect(forecast.breachDates).toContain("2026-09-20");
    expect(daysUntilBreach(forecast)).toBe(11);
  });

  it("reports no breach when the balance stays above the buffer", () => {
    const forecast = computeForecast({
      ...base,
      bufferCents: 20_000,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-01", amountCents: 10_000 })],
    });
    expect(forecast.firstBreachDate).toBeNull();
    expect(forecast.breachDates).toEqual([]);
    expect(daysUntilBreach(forecast)).toBeNull();
  });

  it("treats a balance exactly at the buffer as safe", () => {
    const forecast = computeForecast({
      ...base,
      bufferCents: 20_000,
      accounts: [account({ balanceCents: 20_000 })],
      bills: [],
    });
    expect(forecast.breachDates).toEqual([]);
  });

  it("applies two bills landing on the same day", () => {
    const forecast = computeForecast({
      ...base,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [
        bill({ id: "b1", cadence: "once", nextDue: "2026-09-01", amountCents: 30_000 }),
        bill({ id: "b2", cadence: "once", nextDue: "2026-09-01", amountCents: 20_000 }),
      ],
    });
    const day = forecast.dailyBalances.find((d) => d.date === "2026-09-01")!;
    expect(day.balanceCents).toBe(50_000);
    expect(day.events).toHaveLength(2);
  });

  it("survives a DST transition without gaining or losing a day", () => {
    // Europe/Bratislava springs forward 2026-03-29 and falls back 2026-10-25.
    for (const today of ["2026-03-20", "2026-10-18"]) {
      const forecast = computeForecast({
        ...base,
        today,
        horizonDays: 30,
        accounts: [account()],
        bills: [],
      });
      expect(forecast.dailyBalances).toHaveLength(31);
      expect(new Set(forecast.dailyBalances.map((d) => d.date)).size).toBe(31);
    }
  });

  it("crosses a year boundary cleanly", () => {
    const forecast = computeForecast({
      ...base,
      today: "2026-12-20",
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ nextDue: "2027-01-01", amountCents: 40_000 })],
    });
    expect(forecast.dailyBalances.at(-1)!.date).toBe("2027-01-19");
    expect(
      forecast.dailyBalances.find((d) => d.date === "2027-01-01")!.balanceCents,
    ).toBe(60_000);
  });

  it("handles a zero-day horizon", () => {
    const forecast = computeForecast({
      ...base,
      horizonDays: 0,
      accounts: [account({ balanceCents: 100_000 })],
      bills: [],
    });
    expect(forecast.dailyBalances).toHaveLength(1);
    expect(forecast.minBalanceCents).toBe(100_000);
  });

  it("starts at zero with no accounts at all", () => {
    const forecast = computeForecast({ ...base, accounts: [], bills: [] });
    expect(forecast.currentBalanceCents).toBe(0);
    expect(forecast.minBalanceCents).toBe(0);
  });
});

describe("computeSafeToSpend", () => {
  const history: IncomeObservation[] = [
    { postedOn: "2026-06-15", amountCents: 200_000, description: "mzda" },
    { postedOn: "2026-07-15", amountCents: 200_000, description: "mzda" },
    { postedOn: "2026-08-15", amountCents: 200_000, description: "mzda" },
  ];

  it("subtracts committed bills and the buffer, up to the next paycheck", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-01", amountCents: 50_000 })],
      incomeHistory: history,
      bufferCents: 20_000,
      currency: "EUR",
    });

    expect(result.horizonDate).toBe("2026-09-15");
    expect(result.horizonReason).toBe("next_income");
    expect(result.committedCents).toBe(50_000);
    expect(result.amountCents).toBe(30_000); // 1000 − 500 − 200
    expect(result.isEstimate).toBe(false);
  });

  it("ignores bills falling after the next paycheck", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-20", amountCents: 50_000 })],
      incomeHistory: history,
      bufferCents: 20_000,
      currency: "EUR",
    });
    expect(result.committedCents).toBe(0);
    expect(result.amountCents).toBe(80_000);
  });

  it("does not count a bill due on payday — that paycheck covers it", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account({ balanceCents: 100_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-15", amountCents: 50_000 })],
      incomeHistory: history,
      bufferCents: 0,
      currency: "EUR",
    });
    expect(result.committedCents).toBe(0);
  });

  it("falls back to a 30-day window and marks it an estimate", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account({ balanceCents: 100_000 })],
      bills: [],
      incomeHistory: [],
      bufferCents: 20_000,
      currency: "EUR",
    });
    expect(result.horizonReason).toBe("fallback_30_days");
    expect(result.horizonDate).toBe("2026-09-20");
    expect(result.isEstimate).toBe(true);
  });

  it("marks a two-observation pattern as an estimate", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account()],
      bills: [],
      incomeHistory: history.slice(1),
      bufferCents: 0,
      currency: "EUR",
    });
    expect(result.isEstimate).toBe(true);
  });

  it("goes negative rather than clamping — that is the useful signal", () => {
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [account({ balanceCents: 30_000 })],
      bills: [bill({ cadence: "once", nextDue: "2026-09-01", amountCents: 50_000 })],
      incomeHistory: history,
      bufferCents: 20_000,
      currency: "EUR",
    });
    expect(result.amountCents).toBe(-40_000);
  });

  it("matches a hand calculation end to end (PLAN.md §5.2 criterion 5)", () => {
    // Balance 1 240,00 €; rent 600 on the 1st, phone 25 on the 5th, gym 30 on
    // the 20th (after payday, so excluded); buffer 200; payday the 15th.
    const result = computeSafeToSpend({
      today: "2026-08-21",
      accounts: [
        account({ id: "cur", balanceCents: 104_000 }),
        account({ id: "sav", kind: "savings", balanceCents: 20_000 }),
      ],
      bills: [
        bill({ id: "rent", nextDue: "2026-09-01", amountCents: 60_000 }),
        bill({ id: "phone", nextDue: "2026-09-05", amountCents: 2_500 }),
        bill({ id: "gym", nextDue: "2026-09-20", amountCents: 3_000 }),
      ],
      incomeHistory: history,
      bufferCents: 20_000,
      currency: "EUR",
    });

    expect(result.balanceCents).toBe(124_000);
    expect(result.committedCents).toBe(62_500);
    expect(result.amountCents).toBe(124_000 - 62_500 - 20_000);
    expect(result.amountCents).toBe(41_500); // 415,00 €
  });
});
