import type { CalendarDate } from "@/lib/dates";
import type { Cadence } from "@/lib/db/schema";

/** An account as the engine needs it — no ORM types in the algorithm. */
export type ForecastAccount = {
  id: string;
  name: string;
  kind: "checking" | "savings" | "cash" | "credit_card" | "investment";
  currency: string;
  balanceCents: number;
  isArchived: boolean;
};

export type ForecastBill = {
  id: string;
  name: string;
  amountCents: number;
  currency: string;
  cadence: Cadence;
  nextDue: CalendarDate;
  status: "active" | "paused" | "archived";
  autopay: boolean;
  categoryId?: string | null;
};

/** A historical income transaction, used to infer the paycheck pattern. */
export type IncomeObservation = {
  postedOn: CalendarDate;
  amountCents: number;
  description?: string | null;
};

/** One projected money movement on a specific day. */
export type ForecastEvent = {
  date: CalendarDate;
  /** Signed: negative for bills, positive for income. */
  amountCents: number;
  label: string;
  kind: "bill" | "income";
  /** Present for bills; the bill this occurrence came from. */
  sourceId?: string;
  /** Income only: how much to trust the projection. */
  confidence?: IncomeConfidence;
};

export type IncomeConfidence = "high" | "low";

export type DailyBalance = {
  date: CalendarDate;
  balanceCents: number;
  /** Events landing on this day, for the tooltip. */
  events: ForecastEvent[];
};

export type RecurringIncome = {
  /** Median of the observed amounts — resistant to a one-off bonus. */
  amountCents: number;
  /** Day of month the money usually lands. */
  dayOfMonth: number;
  label: string;
  confidence: IncomeConfidence;
  occurrences: number;
};

export type Forecast = {
  today: CalendarDate;
  horizonDays: number;
  currency: string;
  currentBalanceCents: number;
  bufferCents: number;
  dailyBalances: DailyBalance[];
  minBalanceCents: number;
  minBalanceDate: CalendarDate;
  /** Days on which the projected balance sits below the buffer. */
  breachDates: CalendarDate[];
  /** First breach, or null. The thing the dashboard warns about. */
  firstBreachDate: CalendarDate | null;
  upcomingBills: ForecastEvent[];
  expectedIncome: ForecastEvent[];
  /** Null when no income pattern could be inferred. */
  detectedIncome: RecurringIncome | null;
};

export type SafeToSpend = {
  amountCents: number;
  currency: string;
  /** The date the calculation runs until. */
  horizonDate: CalendarDate;
  /** Why that date: a detected paycheck, or the fallback window. */
  horizonReason: "next_income" | "fallback_30_days";
  balanceCents: number;
  committedCents: number;
  bufferCents: number;
  /** True when we had to guess the window — the UI says so. */
  isEstimate: boolean;
};
