import { defineConfig } from "drizzle-kit";

/**
 * Migrations are generated here and applied with
 * `wrangler d1 migrations apply` (see package.json db:migrate:*), which is why
 * `out` points at the directory wrangler.jsonc declares as `migrations_dir`.
 *
 * `drizzle-kit studio` additionally needs the d1-http credentials below.
 */
export default defineConfig({
  dialect: "sqlite",
  driver: "d1-http",
  schema: "./lib/db/schema.ts",
  out: "./lib/db/migrations",
  dbCredentials: {
    accountId: process.env.CF_ACCOUNT_ID ?? "",
    databaseId: process.env.CF_D1_DATABASE_ID ?? "",
    token: process.env.CLOUDFLARE_API_TOKEN ?? "",
  },
  verbose: true,
  strict: true,
});
