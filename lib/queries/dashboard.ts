import { asc, desc, eq, gt, gte, isNull, ne } from "drizzle-orm";

import { scopedDb } from "@/lib/db/scoped";
import { accounts, bills, transactions, userSettings } from "@/lib/db/schema";
import { ensureUserSeeded, ensureUserSettings } from "@/lib/categorization/seed";
import { addDays, today as todayIn, type CalendarDate } from "@/lib/dates";
import { computeForecast } from "@/lib/forecast/engine";
import { computeSafeToSpend } from "@/lib/forecast/safe-to-spend";
import type {
  Forecast,
  ForecastAccount,
  ForecastBill,
  IncomeObservation,
  SafeToSpend,
} from "@/lib/forecast/types";

export type DashboardData = {
  forecast: Forecast;
  safeToSpend: SafeToSpend;
  accountCount: number;
  hasAnyData: boolean;
  currency: string;
  timezone: string;
  today: CalendarDate;
};

/**
 * Everything the dashboard renders, in one pass.
 *
 * Reads are batched rather than awaited in sequence: on D1 each round trip
 * costs more than the query itself, and the dashboard is the hot path.
 */
export async function getDashboardData(options: {
  timezone: string;
  currency: string;
  now?: Date;
}): Promise<DashboardData> {
  const { db, userId, owned } = await scopedDb();

  await ensureUserSeeded(db, userId);
  const settings = await ensureUserSettings(db, userId);

  const today = todayIn(options.timezone, options.now ?? new Date());
  // 90 days of history is what the income detector needs (PLAN.md §12.1).
  const historyFrom = addDays(today, -90);

  const [accountRows, billRows, incomeRows] = await Promise.all([
    db
      .select()
      .from(accounts)
      .where(owned(accounts, eq(accounts.isArchived, false)))
      .orderBy(asc(accounts.createdAt)),

    db
      .select()
      .from(bills)
      .where(owned(bills, ne(bills.status, "archived")))
      .orderBy(asc(bills.nextDue)),

    db
      .select({
        postedOn: transactions.postedOn,
        amountCents: transactions.amountCents,
        description: transactions.description,
      })
      .from(transactions)
      .where(
        owned(
          transactions,
          gte(transactions.postedOn, historyFrom),
          gt(transactions.amountCents, 0),
        ),
      )
      .orderBy(desc(transactions.postedOn)),
  ]);

  const forecastAccounts: ForecastAccount[] = accountRows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    currency: row.currency,
    balanceCents: row.balanceCents,
    isArchived: row.isArchived,
  }));

  const forecastBills: ForecastBill[] = billRows.map((row) => ({
    id: row.id,
    name: row.name,
    amountCents: row.amountCents,
    currency: row.currency,
    cadence: row.cadence,
    nextDue: row.nextDue,
    status: row.status,
    autopay: row.autopay,
    categoryId: row.categoryId,
  }));

  const incomeHistory: IncomeObservation[] = incomeRows.map((row) => ({
    postedOn: row.postedOn,
    amountCents: row.amountCents,
    description: row.description,
  }));

  const forecast = computeForecast({
    today,
    horizonDays: settings.forecastHorizonDays,
    accounts: forecastAccounts,
    bills: forecastBills,
    incomeHistory,
    bufferCents: settings.bufferCents,
    currency: options.currency,
  });

  const safeToSpend = computeSafeToSpend({
    today,
    accounts: forecastAccounts,
    bills: forecastBills,
    incomeHistory,
    bufferCents: settings.bufferCents,
    currency: options.currency,
    // Reuse the pattern the forecast already inferred.
    detectedIncome: forecast.detectedIncome,
  });

  return {
    forecast,
    safeToSpend,
    accountCount: accountRows.length,
    hasAnyData: accountRows.length > 0,
    currency: options.currency,
    timezone: options.timezone,
    today,
  };
}

/** Settings row for the settings page. */
export async function getUserSettings() {
  const { db, userId } = await scopedDb();
  return ensureUserSettings(db, userId);
}

export async function getAccounts() {
  const { db, owned } = await scopedDb();
  return db
    .select()
    .from(accounts)
    .where(owned(accounts))
    .orderBy(asc(accounts.isArchived), asc(accounts.createdAt));
}

export async function getBills() {
  const { db, owned } = await scopedDb();
  return db
    .select()
    .from(bills)
    .where(owned(bills, ne(bills.status, "archived")))
    .orderBy(asc(bills.nextDue));
}

export type TransactionFilter = {
  limit?: number;
  uncategorizedOnly?: boolean;
};

export async function getTransactions(filter: TransactionFilter = {}) {
  const { db, owned } = await scopedDb();
  const rows = await db
    .select()
    .from(transactions)
    .where(
      owned(
        transactions,
        filter.uncategorizedOnly ? isNull(transactions.categoryId) : undefined,
      ),
    )
    .orderBy(desc(transactions.postedOn), desc(transactions.createdAt))
    .limit(filter.limit ?? 200);
  return rows;
}
