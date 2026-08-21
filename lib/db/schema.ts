import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Drizzle schema for D1 (SQLite).
 *
 * Conventions (see PLAN.md §8):
 *  - Table + column names are snake_case; the TS property names are camelCase
 *    because Better Auth addresses columns by their JS key.
 *  - All money is INTEGER cents, suffixed `_cents`. Never floats.
 *  - All timestamps are INTEGER unix seconds (`{ mode: "timestamp" }`).
 *
 * Phase 0 covers identity only. Money/invoice/investment tables land in the
 * phases that need them so migrations stay small and reviewable.
 */

// ─────────────────────────────── Identity ───────────────────────────────
//
// These four tables are owned by Better Auth. Two names deviate from PLAN.md
// and the deviation is deliberate (recorded in PLAN.md §8):
//
//  - `auth_accounts` — Better Auth's "account" model stores auth provider
//    links. PLAN.md already claims `accounts` for *bank* accounts, so the
//    auth one is prefixed rather than fighting over the name.
//  - `verifications` — replaces the planned `magic_links` table. Better Auth's
//    magic-link plugin issues and consumes its tokens here, so hand-rolling
//    `magic_links` would mean reimplementing the plugin for no gain.

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  name: text("name"),
  image: text("image"),

  // App-specific profile fields, exposed to Better Auth via `additionalFields`.
  locale: text("locale", { enum: ["en", "sk"] })
    .notNull()
    .default("en"),
  timezone: text("timezone").notNull().default("Europe/Bratislava"),
  currencyPrimary: text("currency_primary").notNull().default("EUR"),

  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    uniqueIndex("sessions_token_idx").on(table.token),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const authAccounts = sqliteTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("auth_accounts_user_id_idx").on(table.userId)],
);

export const verifications = sqliteTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    // For magic links this is the email address being verified.
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

// ─────────────────────────────── Settings ───────────────────────────────
//
// Created in Phase 0 because the settings page needs somewhere to persist the
// locale choice; the forecast-related columns are already here so Phase 1 does
// not need a second migration for them.

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Safety buffer kept out of "safe to spend". Default €200. */
  bufferCents: integer("buffer_cents").notNull().default(20000),
  forecastHorizonDays: integer("forecast_horizon_days").notNull().default(30),
  reminderDaysBeforeBill: integer("reminder_days_before_bill").notNull().default(3),
  notifBillDue: integer("notif_bill_due", { mode: "boolean" }).notNull().default(true),
  notifLowBalance: integer("notif_low_balance", { mode: "boolean" })
    .notNull()
    .default(true),
  notifDca: integer("notif_dca", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// ───────────────────────────────── Money ─────────────────────────────────

export const ACCOUNT_KINDS = [
  "checking",
  "savings",
  "cash",
  "credit_card",
  "investment",
] as const;

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ACCOUNT_KINDS }).notNull(),
    currency: text("currency").notNull().default("EUR"),
    /** Integer minor units. Never a float — see lib/money.ts. */
    balanceCents: integer("balance_cents").notNull().default(0),
    provider: text("provider", { enum: ["manual", "gocardless", "xtb"] })
      .notNull()
      .default("manual"),
    gocardlessAccountId: text("gocardless_account_id"),
    lastSyncedAt: integer("last_synced_at", { mode: "timestamp" }),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const CATEGORY_KINDS = ["expense", "income", "transfer"] as const;

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    /**
     * Every user gets their own copy of the default set, seeded on first sign
     * in. PLAN.md §8 originally sketched NULL for shared globals; per-user rows
     * are better here because the user can rename, recolour and budget them,
     * and because it keeps `user_id` non-null on every owned table so the §15
     * scoping rule has no exceptions.
     */
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Both languages on one row, so a category id means the same thing
    // regardless of which locale the reader is in (PLAN.md §11).
    nameEn: text("name_en").notNull(),
    nameSk: text("name_sk").notNull(),
    icon: text("icon"),
    color: text("color"),
    parentId: text("parent_id"),
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull(),
    budgetMonthlyCents: integer("budget_monthly_cents"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("categories_user_id_idx").on(table.userId)],
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** Calendar date the money moved, `YYYY-MM-DD` — see lib/dates.ts on why
     *  this is a date string and not an instant. */
    postedOn: text("posted_on").notNull(),
    /** Negative = money out, positive = money in. */
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    description: text("description"),
    merchant: text("merchant"),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    invoiceId: text("invoice_id"),
    externalId: text("external_id"),
    isPending: integer("is_pending", { mode: "boolean" }).notNull().default(false),
    recurringGroupId: text("recurring_group_id"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("transactions_user_posted_idx").on(table.userId, table.postedOn),
    index("transactions_account_idx").on(table.accountId),
    index("transactions_category_idx").on(table.categoryId),
    // Dedupe on re-sync. SQLite treats NULLs as distinct, so rows without an
    // external id (CSV imports) are unconstrained — which is what we want.
    uniqueIndex("transactions_account_external_idx").on(
      table.accountId,
      table.externalId,
    ),
  ],
);

export const MATCH_FIELDS = ["description", "merchant", "amount"] as const;
export const MATCH_OPS = ["contains", "equals", "regex", "gt", "lt"] as const;

export const rules = sqliteTable(
  "rules",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Lower runs first; first match wins. */
    priority: integer("priority").notNull().default(100),
    matchField: text("match_field", { enum: MATCH_FIELDS }).notNull(),
    matchOp: text("match_op", { enum: MATCH_OPS }).notNull(),
    matchValue: text("match_value").notNull(),
    actionCategoryId: text("action_category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("rules_user_priority_idx").on(table.userId, table.priority)],
);

export const CADENCES = ["monthly", "quarterly", "yearly", "once"] as const;
export type Cadence = (typeof CADENCES)[number];

export const bills = sqliteTable(
  "bills",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    payee: text("payee"),
    /** Stored positive; the forecast subtracts it. */
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    cadence: text("cadence", { enum: CADENCES }).notNull(),
    /** The next occurrence, `YYYY-MM-DD`. Rolled forward as it is paid. */
    nextDue: text("next_due").notNull(),
    autopay: integer("autopay", { mode: "boolean" }).notNull().default(false),
    sourceInvoiceId: text("source_invoice_id"),
    status: text("status", { enum: ["active", "paused", "archived"] })
      .notNull()
      .default("active"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("bills_user_status_idx").on(table.userId, table.status)],
);

export const billPayments = sqliteTable(
  "bill_payments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    billId: text("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    paidOn: text("paid_on").notNull(),
    amountCents: integer("amount_cents").notNull(),
    transactionId: text("transaction_id").references(() => transactions.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("bill_payments_bill_idx").on(table.billId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Rule = typeof rules.$inferSelect;
export type Bill = typeof bills.$inferSelect;
export type NewBill = typeof bills.$inferInsert;
