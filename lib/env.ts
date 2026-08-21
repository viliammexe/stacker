import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Reads a configuration value, wherever this happens to be running.
 *
 * There are two different environments in play and they do not agree:
 *
 *  - `next dev` — `.dev.vars` is loaded by Miniflare and surfaced through
 *    `getCloudflareContext().env`. It does **not** reach `process.env`; Next
 *    only populates that from `.env*` files.
 *  - `wrangler dev` and deployed Workers — OpenNext shims `process.env` from
 *    the Worker env, so both work.
 *
 * Reading `process.env` directly therefore works everywhere except the one
 * command developers actually run all day. Always go through this helper for
 * secrets and config; bindings (D1, R2) keep using `getCloudflareContext()`
 * directly since they are objects, not strings.
 */

/** Config keys the app reads. Extend as phases land. */
export type EnvVarName =
  | "BETTER_AUTH_SECRET"
  | "BETTER_AUTH_URL"
  | "MAGIC_LINK_TRANSPORT"
  | "MAGIC_LINK_FROM"
  | "RESEND_API_KEY"
  | "GOCARDLESS_SECRET_ID"
  | "GOCARDLESS_SECRET_KEY"
  | "ANTHROPIC_API_KEY"
  | "ALPHA_VANTAGE_API_KEY"
  | "FINNHUB_API_KEY"
  | "VAPID_PRIVATE_KEY"
  | "VAPID_SUBJECT";

function nonEmpty(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** Config value, or undefined when unset. Cloudflare env wins over process.env. */
export function envVar(name: EnvVarName): string | undefined {
  let fromContext: unknown;
  try {
    // CloudflareEnv is a closed interface with no index signature, so the
    // widening needs to go via `unknown`.
    const cfEnv = getCloudflareContext().env as unknown as Record<string, unknown>;
    fromContext = cfEnv[name];
  } catch {
    // Outside a request context (scripts, build-time) — fall through.
  }
  return nonEmpty(fromContext) ?? nonEmpty(process.env[name]);
}

/** Config value, or throw. For values whose absence is a misconfiguration. */
export function requireEnvVar(name: EnvVarName): string {
  const value = envVar(name);
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev.vars for local development, ` +
        `or set it with \`wrangler secret put ${name}\` in production.`,
    );
  }
  return value;
}
