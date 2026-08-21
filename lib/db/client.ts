import { drizzle } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

import * as schema from "./schema";

export type Db = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Drizzle client bound to the request's D1 instance.
 *
 * The binding only exists inside a Cloudflare request context, so this must be
 * called per request — never hoisted to a module-level singleton. In `next dev`
 * the context is supplied by Miniflare via `initOpenNextCloudflareForDev()`.
 */
export function getDb(): Db {
  const { env } = getCloudflareContext();
  return drizzle(env.DB, { schema, logger: false });
}

/** Async variant, for static routes where the sync context is unavailable. */
export async function getDbAsync(): Promise<Db> {
  const { env } = await getCloudflareContext({ async: true });
  return drizzle(env.DB, { schema, logger: false });
}

export { schema };
