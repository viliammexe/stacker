import {
  addDays,
  addMonths,
  compareDates,
  daysBetween,
  eachDay,
  parseCalendarDate,
  type CalendarDate,
} from "@/lib/dates";
import type {
  DailyBalance,
  Forecast,
  ForecastAccount,
  ForecastBill,
  ForecastEvent,
  IncomeObservation,
  RecurringIncome,
} from "./types";

/**
 * The cash-flow forecast (PLAN.md §12) — the piece the whole app exists to
 * serve, and the one the user trusts with real numbers.
 *
 * Two decisions shape everything here:
 *
 *  1. **It is a calendar projection, not a timeline of instants.** "Rent leaves
 *     on the 15th" is a claim about the user's local calendar. Every date is a
 *     `YYYY-MM-DD` string; nothing in this file constructs a `Date` from a
 *     timestamp, so no bill can drift a day because of a timezone or DST.
 *  2. **It is pure.** No database, no clock, no locale. Everything it needs is
 *     an argument, which is what makes §12.5's tests possible.
 */

const MONTHS_PER_CADENCE = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
} as const;

/**
 * Every occurrence of a bill falling inside [from, to].
 *
 * Recurrence walks from `nextDue` by whole months, so a bill due on the 31st
 * lands on the 28th/29th in February (see `addMonths`) rather than spilling
 * into March — which is how a standing order actually behaves.
 *
 * A `nextDue` in the past still counts if it lands in the window: an unpaid
 * bill does not stop being owed. Occurrences strictly before `from` are
 * skipped rather than piled onto day one, because the current account balance
 * already reflects whatever really happened.
 */
export function expandBillsIntoOccurrences(
  billList: ForecastBill[],
  from: CalendarDate,
  to: CalendarDate,
): ForecastEvent[] {
  const events: ForecastEvent[] = [];

  for (const bill of billList) {
    if (bill.status !== "active") continue;
    if (bill.amountCents <= 0) continue;

    if (bill.cadence === "once") {
      if (withinWindow(bill.nextDue, from, to)) {
        events.push(billEvent(bill, bill.nextDue));
      }
      continue;
    }

    const stepMonths = MONTHS_PER_CADENCE[bill.cadence];
    // Anchor on the original due day so month-length clamping never
    // "sticks": a bill due the 31st stays a 31st bill after a February.
    const anchor = bill.nextDue;
    const maxIterations = 400; // horizons are days-to-months; this is a guard

    for (let i = 0; i < maxIterations; i++) {
      const occurrence = addMonths(anchor, stepMonths * i);
      if (compareDates(occurrence, to) > 0) break;
      if (withinWindow(occurrence, from, to)) {
        events.push(billEvent(bill, occurrence));
      }
    }
  }

  return events.sort(byDateThenLabel);
}

function withinWindow(
  date: CalendarDate,
  from: CalendarDate,
  to: CalendarDate,
): boolean {
  return compareDates(date, from) >= 0 && compareDates(date, to) <= 0;
}

function billEvent(bill: ForecastBill, date: CalendarDate): ForecastEvent {
  return {
    date,
    amountCents: -Math.abs(bill.amountCents),
    label: bill.name,
    kind: "bill",
    sourceId: bill.id,
  };
}

function byDateThenLabel(a: ForecastEvent, b: ForecastEvent): number {
  return compareDates(a.date, b.date) || a.label.localeCompare(b.label);
}

/**
 * Infer a monthly income pattern from history.
 *
 * Deliberately conservative — a wrong paycheck projection inflates
 * "safe to spend", which is the one error that actually costs the user money.
 * So:
 *   - only positive amounts, and only ones material enough to be a paycheck
 *     (interest of €0.12 is not income);
 *   - group by day-of-month with ±3 days tolerance, per PLAN.md §12.2;
 *   - require at least two occurrences before projecting anything;
 *   - use the *median* amount, so a bonus month doesn't raise the baseline;
 *   - report `confidence: "low"` on two observations so the UI can hedge.
 */
export function detectRecurringIncome(
  observations: IncomeObservation[],
  options: { minAmountCents?: number } = {},
): RecurringIncome | null {
  const minAmount = options.minAmountCents ?? 10_000; // €100
  const income = observations.filter((o) => o.amountCents >= minAmount);
  if (income.length < 2) return null;

  // Bucket by day-of-month, allowing a payday to slide a few days.
  const buckets = new Map<number, IncomeObservation[]>();
  for (const observation of income) {
    const { day } = parseCalendarDate(observation.postedOn);
    const existing = [...buckets.keys()].find(
      (key) => circularDayDistance(key, day) <= 3,
    );
    const key = existing ?? day;
    buckets.set(key, [...(buckets.get(key) ?? []), observation]);
  }

  let best: { day: number; items: IncomeObservation[] } | null = null;
  for (const [day, items] of buckets) {
    // Two payments on the same calendar day of one month are one event, not a
    // pattern — count distinct months.
    const months = new Set(items.map((i) => i.postedOn.slice(0, 7)));
    if (months.size < 2) continue;
    if (!best || months.size > new Set(best.items.map((i) => i.postedOn.slice(0, 7))).size) {
      best = { day, items };
    }
  }

  if (!best) return null;

  const amounts = best.items.map((i) => i.amountCents).sort((a, b) => a - b);
  const monthCount = new Set(best.items.map((i) => i.postedOn.slice(0, 7))).size;

  return {
    amountCents: median(amounts),
    dayOfMonth: best.day,
    label: mostCommonLabel(best.items),
    confidence: monthCount >= 3 ? "high" : "low",
    occurrences: monthCount,
  };
}

/**
 * Distance between two days-of-month, wrapping around the end of the month so
 * the 1st and the 30th read as 2 days apart, not 29.
 */
function circularDayDistance(a: number, b: number): number {
  const direct = Math.abs(a - b);
  return Math.min(direct, 31 - direct);
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function mostCommonLabel(items: IncomeObservation[]): string {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = (item.description ?? "").trim();
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [label, count] of counts) {
    if (count > bestCount) {
      best = label;
      bestCount = count;
    }
  }
  return best || "Income";
}

/** Project a detected income pattern forward across the window. */
export function projectIncome(
  income: RecurringIncome | null,
  from: CalendarDate,
  to: CalendarDate,
): ForecastEvent[] {
  if (!income) return [];

  const events: ForecastEvent[] = [];
  const { year, month } = parseCalendarDate(from);

  for (let i = 0; i < 24; i++) {
    // Re-derive from the anchor day every iteration rather than stepping the
    // previous occurrence forward. Stepping lets February's clamp stick: a
    // payday on the 31st would become the 28th and stay there for good.
    const monthIndex = month - 1 + i;
    const occurrenceYear = year + Math.floor(monthIndex / 12);
    const occurrenceMonth = (((monthIndex % 12) + 12) % 12) + 1;
    const date = clampToMonth(occurrenceYear, occurrenceMonth, income.dayOfMonth);

    if (compareDates(date, to) > 0) break;
    if (withinWindow(date, from, to)) {
      events.push({
        date,
        amountCents: income.amountCents,
        label: income.label,
        kind: "income",
        confidence: income.confidence,
      });
    }
  }

  return events;
}

function clampToMonth(year: number, month: number, day: number): CalendarDate {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(day, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

export type ComputeForecastInput = {
  today: CalendarDate;
  horizonDays: number;
  accounts: ForecastAccount[];
  bills: ForecastBill[];
  incomeHistory: IncomeObservation[];
  bufferCents: number;
  currency: string;
};

/**
 * Daily balance projection across the horizon.
 *
 * Day zero is today *after* today's events, and the horizon is inclusive, so a
 * 30-day forecast yields 31 daily balances.
 */
export function computeForecast(input: ComputeForecastInput): Forecast {
  const {
    today,
    horizonDays,
    accounts,
    bills: billList,
    incomeHistory,
    bufferCents,
    currency,
  } = input;

  const horizonEnd = addDays(today, horizonDays);
  const currentBalanceCents = spendableBalance(accounts);

  const upcomingBills = expandBillsIntoOccurrences(billList, today, horizonEnd);
  const detectedIncome = detectRecurringIncome(incomeHistory);
  const expectedIncome = projectIncome(detectedIncome, today, horizonEnd);

  const byDate = new Map<CalendarDate, ForecastEvent[]>();
  for (const event of [...upcomingBills, ...expectedIncome]) {
    byDate.set(event.date, [...(byDate.get(event.date) ?? []), event]);
  }

  const dailyBalances: DailyBalance[] = [];
  let running = currentBalanceCents;

  for (const date of eachDay(today, horizonEnd)) {
    const events = byDate.get(date) ?? [];
    for (const event of events) running += event.amountCents;
    dailyBalances.push({ date, balanceCents: running, events });
  }

  // `dailyBalances` always has at least one entry (the horizon is inclusive
  // and `horizonDays >= 0`), so the reduce below needs no seed guard.
  const lowest = dailyBalances.reduce((min, day) =>
    day.balanceCents < min.balanceCents ? day : min,
  );

  const breachDates = dailyBalances
    .filter((day) => day.balanceCents < bufferCents)
    .map((day) => day.date);

  return {
    today,
    horizonDays,
    currency,
    currentBalanceCents,
    bufferCents,
    dailyBalances,
    minBalanceCents: lowest.balanceCents,
    minBalanceDate: lowest.date,
    breachDates,
    firstBreachDate: breachDates[0] ?? null,
    upcomingBills,
    expectedIncome,
    detectedIncome,
  };
}

/**
 * Money actually available to spend.
 *
 * Credit cards are excluded (PLAN.md §12.4) — a card's balance is debt, not
 * cash, and adding it would overstate what the user has. Their statements
 * arrive as bills instead. Investment accounts are excluded for the same
 * reason in reverse: the money is real but not spendable this month.
 */
export function spendableBalance(accounts: ForecastAccount[]): number {
  return accounts
    .filter((account) => !account.isArchived)
    .filter((account) => account.kind !== "credit_card")
    .filter((account) => account.kind !== "investment")
    .reduce((total, account) => total + account.balanceCents, 0);
}

/** Days until the projected balance first dips below the buffer. */
export function daysUntilBreach(forecast: Forecast): number | null {
  if (!forecast.firstBreachDate) return null;
  return daysBetween(forecast.today, forecast.firstBreachDate);
}
