import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import en from "./locales/en.json";
import sk from "./locales/sk.json";

const MESSAGES = { en, sk } as const;

/**
 * Locale is cookie-driven rather than path-driven: PLAN.md §11 makes it a user
 * preference, and a single-user app gains nothing from `/sk/...` URLs.
 *
 * The cookie is written on sign-in (from `users.locale`) and by the settings
 * toggle — see app/actions/locale.ts.
 */
export async function resolveLocale(): Promise<Locale> {
  try {
    const value = (await cookies()).get(LOCALE_COOKIE)?.value;
    return isLocale(value) ? value : DEFAULT_LOCALE;
  } catch {
    // Rendering in a context without a request (e.g. a static error page).
    return DEFAULT_LOCALE;
  }
}

/**
 * Note on formatting: money and dates go through lib/money.ts and lib/dates.ts,
 * which map "en"/"sk" onto the full BCP-47 tags (`en-GB`, `sk-SK`) that produce
 * the formats PLAN.md §11 requires. The `formats` below only cover values
 * rendered directly by next-intl in message strings.
 */
export default getRequestConfig(async () => {
  const locale = await resolveLocale();

  return {
    locale,
    messages: MESSAGES[locale],
    timeZone: "Europe/Bratislava",
    formats: {
      dateTime: {
        short: { day: "2-digit", month: "2-digit", year: "numeric" },
        long: { day: "numeric", month: "long", year: "numeric" },
      },
    },
    onError(error) {
      if (process.env.NODE_ENV !== "production") console.warn(error.message);
    },
  };
});
