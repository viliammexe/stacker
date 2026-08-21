import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * Minimal OpenNext config: no incremental cache, no tag cache, no queue.
 *
 * The dashboard is user-scoped and always dynamic, so there is nothing worth
 * caching at the edge yet. If we add cacheable public pages later, revisit
 * `incrementalCache: r2IncrementalCache` — it uses the same R2 free tier.
 */
export default defineCloudflareConfig();
