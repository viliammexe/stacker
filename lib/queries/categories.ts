import { asc } from "drizzle-orm";

import { scopedDb } from "@/lib/db/scoped";
import { categories } from "@/lib/db/schema";
import { ensureUserSeeded } from "@/lib/categorization/seed";
import type { Locale } from "@/lib/i18n/config";

/**
 * Categories with the name already resolved for the reader's locale, so
 * components never have to know that a category carries two names.
 */
export async function getCategoriesForLocale(locale: Locale) {
  const { db, userId, owned } = await scopedDb();
  await ensureUserSeeded(db, userId);

  const rows = await db
    .select()
    .from(categories)
    .where(owned(categories))
    .orderBy(asc(categories.sortOrder), asc(categories.nameEn));

  return rows.map((row) => ({
    id: row.id,
    name: locale === "sk" ? row.nameSk : row.nameEn,
    kind: row.kind,
    icon: row.icon,
  }));
}
