export const LOCALES = ["en", "sk"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie holding the active locale. Read by lib/i18n/request.ts on every render. */
export const LOCALE_COOKIE = "LOCALE";

/** One year — this is a preference, not a session value. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * BCP-47 tags used for Intl formatting. `sk-SK` rather than bare `sk` so that
 * currency and date formats are the Slovak ones (PLAN.md §11: `1 234,56 €`
 * and `DD.MM.YYYY`), not a generic fallback.
 */
export const INTL_LOCALE: Record<Locale, string> = {
  en: "en-GB",
  sk: "sk-SK",
};

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  sk: "Slovenčina",
};
