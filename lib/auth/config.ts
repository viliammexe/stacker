import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";

import { getDb } from "@/lib/db/client";
import { authAccounts, sessions, users, verifications } from "@/lib/db/schema";
import { sendMagicLinkEmail } from "@/lib/auth/email";
import { envVar } from "@/lib/env";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { ulid } from "@/lib/ids";

/** Magic-link TTL, per PLAN.md §15. */
const MAGIC_LINK_TTL_SECONDS = 15 * 60;

/** 32-byte hex token, per PLAN.md §15. */
function generateMagicLinkToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function buildAuth() {
  const db = getDb();

  return betterAuth({
    appName: "Stacker",
    secret: envVar("BETTER_AUTH_SECRET"),
    baseURL: envVar("BETTER_AUTH_URL"),

    database: drizzleAdapter(db, {
      provider: "sqlite",
      // D1 has no interactive transactions; the adapter falls back to
      // sequential statements.
      transaction: false,
      // Keys must match the `modelName`s configured below.
      schema: {
        users,
        sessions,
        auth_accounts: authAccounts,
        verifications,
      },
    }),

    // Magic link only — PLAN.md §4 says no passwords.
    emailAndPassword: { enabled: false },

    user: {
      modelName: "users",
      additionalFields: {
        locale: { type: "string", required: false, defaultValue: DEFAULT_LOCALE },
        timezone: {
          type: "string",
          required: false,
          defaultValue: "Europe/Bratislava",
        },
        currencyPrimary: { type: "string", required: false, defaultValue: "EUR" },
      },
    },
    session: {
      modelName: "sessions",
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh at most once a day
    },
    account: { modelName: "auth_accounts" },
    verification: { modelName: "verifications" },

    advanced: {
      database: {
        // PLAN.md §8: ULID primary keys.
        generateId: () => ulid(),
      },
    },

    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_TTL_SECONDS,
        generateToken: generateMagicLinkToken,
        // Deviation from PLAN.md §15 (in our favour): the token is hashed at
        // rest, so a D1 leak does not hand over live sign-in links.
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }, ctx) => {
          // Best effort: honour the locale the login form was rendered in.
          const cookieLocale = ctx?.request?.headers
            ?.get("cookie")
            ?.match(/(?:^|;\s*)LOCALE=([^;]+)/)?.[1];
          const locale = isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;
          await sendMagicLinkEmail({ email, url, locale });
        },
      }),
      // Must stay last: it flushes Set-Cookie headers into the Next.js
      // response and expects every other plugin to have run already.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof buildAuth>;

/**
 * Better Auth instance for the current request.
 *
 * Built per call rather than at module scope because it closes over the D1
 * binding, which only exists inside a Cloudflare request context.
 */
export function getAuth(): Auth {
  return buildAuth();
}
