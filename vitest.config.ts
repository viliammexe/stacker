import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // The forecast engine is the piece users trust with real numbers
    // (PLAN.md §12.5); keep its coverage visible.
    coverage: {
      include: ["lib/**/*.ts"],
      exclude: ["lib/db/migrations/**", "lib/i18n/locales/**"],
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
