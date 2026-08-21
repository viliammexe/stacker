"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { scopedDb } from "@/lib/db/scoped";
import { accounts, rules, transactions } from "@/lib/db/schema";
import { chunkForInsert } from "@/lib/db/chunk";
import { categorize, type EvaluableRule } from "@/lib/categorization/rules";
import { mapRows, type ColumnMapping, type MappedRow } from "@/lib/csv/mapping";
import { ulid } from "@/lib/ids";
import type { ActionResult } from "./accounts";

export type ImportSummary = {
  imported: number;
  duplicates: number;
  failed: number;
  categorized: number;
};

const mappingSchema = z.object({
  date: z.number().int().min(0),
  amount: z.number().int().min(0),
  description: z.number().int().min(0),
  amountOut: z.number().int().min(0).optional(),
  merchant: z.number().int().min(0).optional(),
  externalId: z.number().int().min(0).optional(),
});

const payloadSchema = z.object({
  accountId: z.string().min(1),
  mapping: mappingSchema,
  rows: z.array(z.array(z.string())).max(5000),
});

/**
 * Import mapped CSV rows into an account.
 *
 * Two things happen beyond the insert:
 *
 *  - **Dedupe.** Re-importing an overlapping export is normal (you download
 *    "last 90 days" every month), so a row matching an existing transaction on
 *    date + amount + description is skipped rather than duplicated. PLAN.md §2
 *    promises the forecast is trustworthy; double-counted rent breaks that.
 *  - **Categorisation.** Rules run at import time so the ledger is useful
 *    immediately, and anything unmatched lands in the uncategorized queue.
 */
export async function importTransactions(
  payload: unknown,
): Promise<(ActionResult & { summary?: ImportSummary }) | ActionResult> {
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "invalid_payload" };

  const { accountId, mapping, rows } = parsed.data;
  const { db, userId, owned } = await scopedDb();

  // Ownership check before anything else — the account id came from a client.
  const account = (
    await db
      .select()
      .from(accounts)
      .where(owned(accounts, eq(accounts.id, accountId)))
      .limit(1)
  )[0];
  if (!account) return { ok: false, error: "account_not_found" };

  const { rows: mapped, errors } = mapRows(rows, mapping as ColumnMapping);
  if (mapped.length === 0) {
    return { ok: false, error: errors.length > 0 ? "all_rows_failed" : "no_rows" };
  }

  const ruleRows = await db
    .select()
    .from(rules)
    .where(owned(rules, eq(rules.isActive, true)));

  const evaluable: EvaluableRule[] = ruleRows.map((row) => ({
    id: row.id,
    priority: row.priority,
    matchField: row.matchField,
    matchOp: row.matchOp,
    matchValue: row.matchValue,
    actionCategoryId: row.actionCategoryId,
    isActive: row.isActive,
  }));

  const existingKeys = await loadExistingKeys(
    db,
    owned(transactions, eq(transactions.accountId, accountId)),
    mapped,
  );

  const seenInBatch = new Set<string>();
  const toInsert = [];
  let duplicates = 0;
  let categorized = 0;

  for (const row of mapped) {
    const key = dedupeKey(row);
    if (existingKeys.has(key) || seenInBatch.has(key)) {
      duplicates++;
      continue;
    }
    seenInBatch.add(key);

    const categoryId = categorize(
      {
        description: row.description,
        merchant: row.merchant,
        amountCents: row.amountCents,
      },
      evaluable,
    );
    if (categoryId) categorized++;

    toInsert.push({
      id: ulid(),
      userId,
      accountId,
      postedOn: row.postedOn,
      amountCents: row.amountCents,
      currency: account.currency,
      description: row.description,
      merchant: row.merchant,
      categoryId,
      externalId: row.externalId,
      isPending: false,
    });
  }

  // D1 binds at most 100 parameters per query, so a multi-row insert is capped
  // by `rows × columns`, not by row count alone.
  const TRANSACTION_COLUMNS = 12;
  for (const chunk of chunkForInsert(toInsert, TRANSACTION_COLUMNS)) {
    await db.insert(transactions).values(chunk).onConflictDoNothing();
  }

  revalidatePath("/transactions");
  revalidatePath("/");

  return {
    ok: true,
    summary: {
      imported: toInsert.length,
      duplicates,
      failed: errors.length,
      categorized,
    },
  };
}

/**
 * A transaction's identity for dedupe purposes.
 *
 * Date + amount + a normalised description. Two genuinely distinct coffees on
 * the same day for the same amount at the same shop would collapse into one —
 * accepted deliberately, because a double-counted €600 rent distorts the
 * forecast far more than a missing €2.40.
 */
function dedupeKey(row: MappedRow): string {
  const description = row.description.toLowerCase().replace(/\s+/g, " ").trim();
  return `${row.postedOn}|${row.amountCents}|${description}`;
}

async function loadExistingKeys(
  db: Awaited<ReturnType<typeof scopedDb>>["db"],
  scope: ReturnType<Awaited<ReturnType<typeof scopedDb>>["owned"]>,
  incoming: MappedRow[],
): Promise<Set<string>> {
  const dates = [...new Set(incoming.map((row) => row.postedOn))];
  if (dates.length === 0) return new Set();

  // Only fetch the dates this import touches, not the whole ledger.
  const existing = await db
    .select({
      postedOn: transactions.postedOn,
      amountCents: transactions.amountCents,
      description: transactions.description,
    })
    .from(transactions)
    .where(and(scope, inArray(transactions.postedOn, dates)));

  return new Set(
    existing.map((row) =>
      dedupeKey({
        postedOn: row.postedOn,
        amountCents: row.amountCents,
        description: row.description ?? "",
        merchant: null,
        externalId: null,
      }),
    ),
  );
}
