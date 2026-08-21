import { eq } from "drizzle-orm";

import type { Db } from "@/lib/db/client";
import { categories, rules, userSettings } from "@/lib/db/schema";
import { chunkForInsert, chunkStatements } from "@/lib/db/chunk";
import { ulid } from "@/lib/ids";
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from "./defaults";

/**
 * Give a new user their starting categories, rules and settings row.
 *
 * Idempotent by design: it checks for existing categories first and does
 * nothing if any are present. It runs on dashboard load rather than in a
 * sign-up hook, so a user created before this shipped still gets seeded, and
 * a half-finished seed is repaired on the next visit.
 */
export async function ensureUserSeeded(db: Db, userId: string): Promise<void> {
  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.userId, userId))
    .limit(1);

  if (existing.length > 0) return;

  const categoryIdBySlug = new Map<string, string>();
  const categoryRows = DEFAULT_CATEGORIES.map((category) => {
    const id = ulid();
    categoryIdBySlug.set(category.slug, id);
    return {
      id,
      userId,
      nameEn: category.nameEn,
      nameSk: category.nameSk,
      kind: category.kind,
      icon: category.icon,
      sortOrder: category.sortOrder,
    };
  });

  const ruleRows = DEFAULT_RULES.flatMap((seed) => {
    const actionCategoryId = categoryIdBySlug.get(seed.categorySlug);
    // Guarded by a unit test, but a missing slug must never abort the seed and
    // leave the user with categories and no rules.
    if (!actionCategoryId) return [];
    return [
      {
        id: ulid(),
        userId,
        priority: seed.priority,
        matchField: seed.matchField,
        matchOp: seed.matchOp,
        matchValue: seed.matchValue,
        actionCategoryId,
        isActive: true,
      },
    ];
  });

  // Chunked to stay under D1's 100-bound-parameter ceiling — the default rule
  // set alone is ~50 rows, which is well past it in a single insert.
  const statements = [
    ...chunkForInsert(categoryRows, CATEGORY_COLUMNS).map((chunk) =>
      db.insert(categories).values(chunk),
    ),
    ...chunkForInsert(ruleRows, RULE_COLUMNS).map((chunk) =>
      db.insert(rules).values(chunk),
    ),
    db
      .insert(userSettings)
      .values({ userId, updatedAt: new Date() })
      .onConflictDoNothing(),
  ] as const;

  // D1 has no interactive transactions; `batch` applies a group atomically and
  // costs one round trip.
  for (const group of chunkStatements([...statements])) {
    // `batch` is typed for a non-empty tuple; the cast keeps that contract
    // while letting us build the list dynamically.
    await db.batch(group as unknown as [(typeof group)[number]]);
  }
}

const CATEGORY_COLUMNS = 8;
const RULE_COLUMNS = 8;

/** The user's settings row, creating it with defaults if missing. */
export async function ensureUserSettings(db: Db, userId: string) {
  const rows = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  const existing = rows[0];
  if (existing) return existing;

  await db
    .insert(userSettings)
    .values({ userId, updatedAt: new Date() })
    .onConflictDoNothing();

  const created = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  // The row exists by now — either we inserted it, or a concurrent request did
  // and our insert no-opped.
  return created[0]!;
}
