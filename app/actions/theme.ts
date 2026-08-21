"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import {
  THEME_COOKIE,
  THEME_COOKIE_MAX_AGE,
  isTheme,
  type Theme,
} from "@/lib/theme";

export async function setTheme(next: Theme): Promise<void> {
  if (!isTheme(next)) throw new Error(`Unsupported theme: ${next}`);

  const store = await cookies();
  store.set(THEME_COOKIE, next, {
    maxAge: THEME_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  });

  revalidatePath("/", "layout");
}
