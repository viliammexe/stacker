"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  isLocale,
  type Locale,
} from "@/lib/i18n/config";

/**
 * Switch the UI language.
 *
 * Writes the cookie that lib/i18n/request.ts reads, and — when signed in —
 * persists the choice to `users.locale` so a new device picks it up and
 * emails go out in the right language.
 */
export async function setLocale(next: Locale): Promise<void> {
  if (!isLocale(next)) {
    throw new Error(`Unsupported locale: ${next}`);
  }

  const store = await cookies();
  store.set(LOCALE_COOKIE, next, {
    maxAge: LOCALE_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
    // Not httpOnly: it is a display preference, and the service worker may
    // want to read it when serving the offline shell.
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  });

  const session = await getSession();
  if (session) {
    const db = getDb();
    await db
      .update(users)
      .set({ locale: next, updatedAt: new Date() })
      .where(eq(users.id, session.user.id));
  }

  revalidatePath("/", "layout");
}
