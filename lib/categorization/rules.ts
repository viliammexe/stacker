/**
 * The rule evaluator (PLAN.md §13.1): ordered by priority, first match wins,
 * no match leaves the transaction uncategorized for the review queue.
 */

export type EvaluableRule = {
  id: string;
  priority: number;
  matchField: "description" | "merchant" | "amount";
  matchOp: "contains" | "equals" | "regex" | "gt" | "lt";
  matchValue: string;
  actionCategoryId: string;
  isActive: boolean;
};

export type CategorizableTransaction = {
  description?: string | null;
  merchant?: string | null;
  amountCents: number;
};

/**
 * Normalise for comparison: casefold and strip diacritics.
 *
 * Slovak bank exports are wildly inconsistent about accents — the same
 * merchant appears as "LEKÁREŇ", "LEKAREN" and "Lekáreň" across statements
 * from one bank. Matching on the stripped form means one rule catches all
 * three, and a user typing "lekáreň" naturally still matches "LEKAREN".
 */
export function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // combining marks left by NFD
    .toLowerCase()
    .trim();
}

function fieldValue(
  transaction: CategorizableTransaction,
  field: EvaluableRule["matchField"],
): string | number | null {
  switch (field) {
    case "description":
      return transaction.description ?? null;
    case "merchant":
      return transaction.merchant ?? null;
    case "amount":
      return transaction.amountCents;
  }
}

/** Does one rule match? Invalid regex is treated as "no match", never a throw. */
export function ruleMatches(
  rule: EvaluableRule,
  transaction: CategorizableTransaction,
): boolean {
  const raw = fieldValue(transaction, rule.matchField);
  if (raw === null) return false;

  // Numeric comparisons only make sense on the amount, and they compare
  // magnitude: a user writing "amount > 100" means "more than €100", not
  // "greater than −100 for an expense".
  if (rule.matchOp === "gt" || rule.matchOp === "lt") {
    if (typeof raw !== "number") return false;
    const threshold = Number(rule.matchValue);
    if (!Number.isFinite(threshold)) return false;
    return rule.matchOp === "gt"
      ? Math.abs(raw) > threshold
      : Math.abs(raw) < threshold;
  }

  const haystack = normalizeForMatch(String(raw));
  const needle = normalizeForMatch(rule.matchValue);
  if (needle === "") return false;

  switch (rule.matchOp) {
    case "contains":
      return haystack.includes(needle);
    case "equals":
      return haystack === needle;
    case "regex":
      try {
        // Built against the normalised haystack, so patterns stay accent- and
        // case-agnostic like the other operators.
        return new RegExp(needle, "u").test(haystack);
      } catch {
        // A user-authored pattern that does not compile must not break an
        // import of 900 transactions.
        return false;
      }
  }
}

/**
 * First matching rule's category, or null.
 *
 * Rules are sorted here rather than trusted from the caller: the ordering *is*
 * the semantics, and a query that forgot its ORDER BY would otherwise produce
 * silently different categorisation.
 */
export function categorize(
  transaction: CategorizableTransaction,
  rules: EvaluableRule[],
): string | null {
  const ordered = [...rules]
    .filter((rule) => rule.isActive)
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));

  for (const rule of ordered) {
    if (ruleMatches(rule, transaction)) return rule.actionCategoryId;
  }
  return null;
}

/** Categorize a batch, preserving input order. */
export function categorizeAll<T extends CategorizableTransaction>(
  transactions: T[],
  rules: EvaluableRule[],
): (T & { categoryId: string | null })[] {
  return transactions.map((transaction) => ({
    ...transaction,
    categoryId: categorize(transaction, rules),
  }));
}
