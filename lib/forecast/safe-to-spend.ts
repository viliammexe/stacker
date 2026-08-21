import { addDays, compareDates, type CalendarDate } from "@/lib/dates";
import { expandBillsIntoOccurrences, spendableBalance } from "./engine";
import type {
  ForecastAccount,
  ForecastBill,
  IncomeObservation,
  RecurringIncome,
  SafeToSpend,
} from "./types";
import { detectRecurringIncome, projectIncome } from "./engine";

/**
 * The headline number: what the user can spend today without breaking
 * anything (PLAN.md §12.3).
 *
 *     balance − bills due before the next paycheck − buffer
 *
 * The window matters more than the arithmetic. Ending it at the next paycheck
 * is what makes the number mean "until money comes in again". With no
 * detectable income pattern we fall back to 30 days and mark the result an
 * estimate, so the UI can say so rather than quietly present a guess as fact.
 *
 * This can go negative, and it should be allowed to: "you are €40 short of
 * covering what's already committed" is the single most useful thing the app
 * can tell someone. Clamping it to zero would hide exactly that.
 */
export function computeSafeToSpend(input: {
  today: CalendarDate;
  accounts: ForecastAccount[];
  bills: ForecastBill[];
  incomeHistory: IncomeObservation[];
  bufferCents: number;
  currency: string;
  /** Pass a pre-computed pattern to avoid detecting twice in one render. */
  detectedIncome?: RecurringIncome | null;
}): SafeToSpend {
  const { today, accounts, bills, incomeHistory, bufferCents, currency } = input;

  const balanceCents = spendableBalance(accounts);
  const income =
    input.detectedIncome !== undefined
      ? input.detectedIncome
      : detectRecurringIncome(incomeHistory);

  const fallbackHorizon = addDays(today, 30);
  const nextIncomeDate = firstIncomeAfter(income, today, fallbackHorizon);

  const horizonDate = nextIncomeDate ?? fallbackHorizon;
  const horizonReason = nextIncomeDate ? "next_income" : "fallback_30_days";

  // Bills due strictly before the paycheck lands. A bill due *on* payday is
  // covered by that paycheck, so it does not eat into today's spendable money.
  const committed = expandBillsIntoOccurrences(bills, today, horizonDate)
    .filter((event) => compareDates(event.date, horizonDate) < 0)
    .reduce((total, event) => total + Math.abs(event.amountCents), 0);

  return {
    amountCents: balanceCents - committed - bufferCents,
    currency,
    horizonDate,
    horizonReason,
    balanceCents,
    committedCents: committed,
    bufferCents,
    isEstimate: horizonReason === "fallback_30_days" || income?.confidence === "low",
  };
}

function firstIncomeAfter(
  income: RecurringIncome | null,
  today: CalendarDate,
  searchUntil: CalendarDate,
): CalendarDate | null {
  if (!income) return null;
  // Look one day past today: money landing today is already in the balance.
  const projected = projectIncome(income, addDays(today, 1), searchUntil);
  return projected[0]?.date ?? null;
}
