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

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
