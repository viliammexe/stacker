import { and, eq, type SQL } from "drizzle-orm";

import { getDb, type Db } from "./client";
import { requireUserId } from "@/lib/auth/session";
import {
  accounts,
  billPayments,
  bills,
  categories,
  rules,
  transactions,
} from "./schema";

/**
 * User-scoped data access (PLAN.md §15: "every query includes
 * `WHERE user_id = :currentUserId`").
 *
 * A convention that every query *should* filter by user is one forgotten
 * `where` away from leaking another household's finances. This module makes
 * the scope structural: route and action code calls `scopedDb()`, gets back
 * the session's user id alongside the client, and builds every predicate
 * through `owned()`, which always ANDs in the ownership check.
 *
 * Every user-owned table is listed below — including `categories`, since each
 * user gets their own seeded copies rather than sharing global rows. That
 * uniformity is the point: there is no table where the ownership check is
 * "special".
 */

const OWNED_TABLES = {
  accounts,
  transactions,
  categories,
  bills,
  billPayments,
  rules,
} as const;

export type OwnedTable = (typeof OWNED_TABLES)[keyof typeof OWNED_TABLES];

export type ScopedDb = {
  db: Db;
  userId: string;
  /**
   * `WHERE user_id = <session user>` AND anything else you pass.
   * Use for every read and write against a user-owned table.
   */
  owned: (table: OwnedTable, ...extra: (SQL | undefined)[]) => SQL;
};

/** Drizzle client plus the signed-in user's id. Redirects when signed out. */
export async function scopedDb(): Promise<ScopedDb> {
  const userId = await requireUserId();
  const db = getDb();

  return {
    db,
    userId,
    owned(table, ...extra) {
      const predicate = and(
        eq(table.userId, userId),
        ...extra.filter((clause): clause is SQL => clause !== undefined),
      );
      // `and()` only returns undefined when given nothing; the ownership
      // clause is always present, so this is total.
      return predicate as SQL;
    },
  };
}
