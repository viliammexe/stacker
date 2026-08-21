import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth } from "@/lib/auth/config";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  locale: string;
  timezone: string;
  currencyPrimary: string;
};

/**
 * Current session, or null when signed out.
 *
 * `cache()` dedupes this across a single render pass, so a layout and the page
 * inside it share one D1 round trip.
 */
export const getSession = cache(async () => {
  // `headers()` first, deliberately. During Next's static-generation pass it
  // throws the bailout signal that marks the route dynamic; building the auth
  // instance first would instead hit `getCloudflareContext()` outside a
  // request and throw a real error.
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
});

/**
 * Session guard for authenticated routes. Redirects to /login when signed out.
 *
 * This is the only place route code should decide "am I logged in" — see
 * PLAN.md §15 on user scoping.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

/** Signed-in user's id, for scoping every query. Throws if signed out. */
export async function requireUserId(): Promise<string> {
  const session = await requireSession();
  return session.user.id;
}
