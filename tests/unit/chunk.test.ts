import { describe, expect, it } from "vitest";

import {
  D1_MAX_BOUND_PARAMS,
  chunkForInsert,
  chunkStatements,
  maxRowsPerInsert,
} from "@/lib/db/chunk";
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from "@/lib/categorization/defaults";

describe("chunkForInsert", () => {
  it("keeps every chunk inside D1's parameter budget", () => {
    for (const columns of [4, 8, 12, 15]) {
      for (const chunk of chunkForInsert(Array.from({ length: 500 }), columns)) {
        expect(chunk.length * columns).toBeLessThanOrEqual(D1_MAX_BOUND_PARAMS);
      }
    }
  });

  it("never emits an empty chunk, and loses no rows", () => {
    const rows = Array.from({ length: 47 }, (_, i) => i);
    const chunks = chunkForInsert(rows, 8);
    expect(chunks.every((c) => c.length > 0)).toBe(true);
    expect(chunks.flat()).toEqual(rows);
  });

  it("handles an empty input", () => {
    expect(chunkForInsert([], 8)).toEqual([]);
  });

  it("always allows at least one row, even for a very wide table", () => {
    expect(maxRowsPerInsert(500)).toBe(1);
  });

  it("chunks the real seed data safely — this is what broke in dev", () => {
    // 15 categories x 8 columns = 120 params in one insert: already over.
    for (const chunk of chunkForInsert(DEFAULT_CATEGORIES, 8)) {
      expect(chunk.length * 8).toBeLessThanOrEqual(D1_MAX_BOUND_PARAMS);
    }
    for (const chunk of chunkForInsert(DEFAULT_RULES, 8)) {
      expect(chunk.length * 8).toBeLessThanOrEqual(D1_MAX_BOUND_PARAMS);
    }
  });
});

describe("chunkStatements", () => {
  it("groups without losing statements", () => {
    const statements = Array.from({ length: 45 }, (_, i) => i);
    const groups = chunkStatements(statements, 20);
    expect(groups.map((g) => g.length)).toEqual([20, 20, 5]);
    expect(groups.flat()).toEqual(statements);
  });
});
