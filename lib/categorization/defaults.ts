import type { MATCH_FIELDS, MATCH_OPS } from "@/lib/db/schema";

/**
 * The starter category set and rule seed (PLAN.md §13.2), bilingual on every
 * row so a category id means the same thing in either locale.
 *
 * `slug` is a stable handle used to wire rules to categories at seed time —
 * ids are ULIDs generated per user, so the rules cannot reference them
 * directly.
 */

export type DefaultCategory = {
  slug: string;
  nameEn: string;
  nameSk: string;
  kind: "expense" | "income" | "transfer";
  icon: string;
  sortOrder: number;
};

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  // Income first — it is what the forecast leans on.
  { slug: "salary", nameEn: "Salary", nameSk: "Mzda", kind: "income", icon: "wallet", sortOrder: 10 },
  { slug: "other-income", nameEn: "Other income", nameSk: "Iný príjem", kind: "income", icon: "plus", sortOrder: 20 },

  { slug: "housing", nameEn: "Housing", nameSk: "Bývanie", kind: "expense", icon: "house", sortOrder: 100 },
  { slug: "utilities", nameEn: "Utilities", nameSk: "Energie", kind: "expense", icon: "zap", sortOrder: 110 },
  { slug: "groceries", nameEn: "Groceries", nameSk: "Potraviny", kind: "expense", icon: "shopping-basket", sortOrder: 120 },
  { slug: "eating-out", nameEn: "Eating out", nameSk: "Reštaurácie", kind: "expense", icon: "utensils", sortOrder: 130 },
  { slug: "transport", nameEn: "Transport", nameSk: "Doprava", kind: "expense", icon: "bus", sortOrder: 140 },
  { slug: "subscriptions", nameEn: "Subscriptions", nameSk: "Predplatné", kind: "expense", icon: "repeat", sortOrder: 150 },
  { slug: "health", nameEn: "Health", nameSk: "Zdravie", kind: "expense", icon: "heart-pulse", sortOrder: 160 },
  { slug: "shopping", nameEn: "Shopping", nameSk: "Nákupy", kind: "expense", icon: "shopping-bag", sortOrder: 170 },
  { slug: "leisure", nameEn: "Leisure", nameSk: "Voľný čas", kind: "expense", icon: "ticket", sortOrder: 180 },
  { slug: "fees", nameEn: "Fees & charges", nameSk: "Poplatky", kind: "expense", icon: "receipt", sortOrder: 190 },
  { slug: "other", nameEn: "Other", nameSk: "Ostatné", kind: "expense", icon: "circle-dashed", sortOrder: 900 },

  { slug: "transfer", nameEn: "Transfer", nameSk: "Prevod", kind: "transfer", icon: "arrow-left-right", sortOrder: 950 },
  { slug: "savings", nameEn: "Savings", nameSk: "Sporenie", kind: "transfer", icon: "piggy-bank", sortOrder: 960 },
];

export type DefaultRule = {
  /** Lower runs first. */
  priority: number;
  matchField: (typeof MATCH_FIELDS)[number];
  matchOp: (typeof MATCH_OPS)[number];
  matchValue: string;
  categorySlug: string;
};

/**
 * Seed rules for merchants a Slovak account actually sees.
 *
 * Matching is case-insensitive and accent-insensitive (see `rules.ts`), which
 * matters here: bank statements render the same merchant as "BILLA", "Billa"
 * and occasionally "BILLA  BRATISLAVA" with the diacritics stripped.
 */
export const DEFAULT_RULES: DefaultRule[] = [
  // Groceries — the Slovak big four plus the discounters.
  { priority: 10, matchField: "description", matchOp: "contains", matchValue: "TESCO", categorySlug: "groceries" },
  { priority: 11, matchField: "description", matchOp: "contains", matchValue: "LIDL", categorySlug: "groceries" },
  { priority: 12, matchField: "description", matchOp: "contains", matchValue: "KAUFLAND", categorySlug: "groceries" },
  { priority: 13, matchField: "description", matchOp: "contains", matchValue: "BILLA", categorySlug: "groceries" },
  { priority: 14, matchField: "description", matchOp: "contains", matchValue: "COOP JEDNOTA", categorySlug: "groceries" },
  { priority: 15, matchField: "description", matchOp: "contains", matchValue: "YEME", categorySlug: "groceries" },
  { priority: 16, matchField: "description", matchOp: "contains", matchValue: "TERNO", categorySlug: "groceries" },

  // Subscriptions.
  { priority: 20, matchField: "description", matchOp: "contains", matchValue: "SPOTIFY", categorySlug: "subscriptions" },
  { priority: 21, matchField: "description", matchOp: "contains", matchValue: "NETFLIX", categorySlug: "subscriptions" },
  { priority: 22, matchField: "description", matchOp: "contains", matchValue: "APPLE.COM/BILL", categorySlug: "subscriptions" },
  { priority: 23, matchField: "description", matchOp: "contains", matchValue: "GOOGLE", categorySlug: "subscriptions" },
  { priority: 24, matchField: "description", matchOp: "contains", matchValue: "DISNEY", categorySlug: "subscriptions" },
  { priority: 25, matchField: "description", matchOp: "contains", matchValue: "HBO", categorySlug: "subscriptions" },

  // Utilities and telco.
  { priority: 30, matchField: "description", matchOp: "contains", matchValue: "SPP", categorySlug: "utilities" },
  { priority: 31, matchField: "description", matchOp: "contains", matchValue: "ZSE", categorySlug: "utilities" },
  { priority: 32, matchField: "description", matchOp: "contains", matchValue: "VSE", categorySlug: "utilities" },
  { priority: 33, matchField: "description", matchOp: "contains", matchValue: "SSE", categorySlug: "utilities" },
  { priority: 34, matchField: "description", matchOp: "contains", matchValue: "BVS", categorySlug: "utilities" },
  { priority: 35, matchField: "description", matchOp: "contains", matchValue: "ORANGE", categorySlug: "utilities" },
  { priority: 36, matchField: "description", matchOp: "contains", matchValue: "TELEKOM", categorySlug: "utilities" },
  { priority: 37, matchField: "description", matchOp: "contains", matchValue: "O2 SLOVAKIA", categorySlug: "utilities" },
  { priority: 38, matchField: "description", matchOp: "contains", matchValue: "UPC", categorySlug: "utilities" },

  // Transport.
  { priority: 40, matchField: "description", matchOp: "contains", matchValue: "BOLT", categorySlug: "transport" },
  { priority: 41, matchField: "description", matchOp: "contains", matchValue: "UBER", categorySlug: "transport" },
  { priority: 42, matchField: "description", matchOp: "contains", matchValue: "SLOVNAFT", categorySlug: "transport" },
  { priority: 43, matchField: "description", matchOp: "contains", matchValue: "OMV", categorySlug: "transport" },
  { priority: 44, matchField: "description", matchOp: "contains", matchValue: "SHELL", categorySlug: "transport" },
  { priority: 45, matchField: "description", matchOp: "contains", matchValue: "DPB", categorySlug: "transport" },
  { priority: 46, matchField: "description", matchOp: "contains", matchValue: "ZSSK", categorySlug: "transport" },
  { priority: 47, matchField: "description", matchOp: "contains", matchValue: "REGIOJET", categorySlug: "transport" },

  // Eating out and delivery.
  { priority: 50, matchField: "description", matchOp: "contains", matchValue: "WOLT", categorySlug: "eating-out" },
  { priority: 51, matchField: "description", matchOp: "contains", matchValue: "BOLT FOOD", categorySlug: "eating-out" },
  { priority: 52, matchField: "description", matchOp: "contains", matchValue: "FOODORA", categorySlug: "eating-out" },
  { priority: 53, matchField: "description", matchOp: "contains", matchValue: "MCDONALD", categorySlug: "eating-out" },
  { priority: 54, matchField: "description", matchOp: "contains", matchValue: "KFC", categorySlug: "eating-out" },
  { priority: 55, matchField: "description", matchOp: "contains", matchValue: "STARBUCKS", categorySlug: "eating-out" },

  // Health.
  { priority: 60, matchField: "description", matchOp: "contains", matchValue: "DR.MAX", categorySlug: "health" },
  { priority: 61, matchField: "description", matchOp: "contains", matchValue: "BENU", categorySlug: "health" },
  { priority: 62, matchField: "description", matchOp: "contains", matchValue: "LEKAREN", categorySlug: "health" },

  // Shopping.
  { priority: 70, matchField: "description", matchOp: "contains", matchValue: "ALZA", categorySlug: "shopping" },
  { priority: 71, matchField: "description", matchOp: "contains", matchValue: "MALL.SK", categorySlug: "shopping" },
  { priority: 72, matchField: "description", matchOp: "contains", matchValue: "DATART", categorySlug: "shopping" },
  { priority: 73, matchField: "description", matchOp: "contains", matchValue: "IKEA", categorySlug: "shopping" },
  { priority: 74, matchField: "description", matchOp: "contains", matchValue: "PEPCO", categorySlug: "shopping" },

  // Housing.
  { priority: 80, matchField: "description", matchOp: "contains", matchValue: "NAJOMNE", categorySlug: "housing" },
  { priority: 81, matchField: "description", matchOp: "contains", matchValue: "SPRAVA BYTOV", categorySlug: "housing" },

  // Fees.
  { priority: 90, matchField: "description", matchOp: "contains", matchValue: "POPLATOK", categorySlug: "fees" },
  { priority: 91, matchField: "description", matchOp: "contains", matchValue: "UROK", categorySlug: "fees" },

  // Income. Deliberately last: these match on generic words, so every
  // merchant rule above gets first refusal. They are description matches, so
  // an outgoing payment mentioning "mzda" would also match — acceptable at
  // this priority, and the user can correct it in the uncategorized queue.
  { priority: 200, matchField: "description", matchOp: "contains", matchValue: "MZDA", categorySlug: "salary" },
  { priority: 201, matchField: "description", matchOp: "contains", matchValue: "VYPLATA", categorySlug: "salary" },
  { priority: 202, matchField: "description", matchOp: "contains", matchValue: "SALARY", categorySlug: "salary" },
];
