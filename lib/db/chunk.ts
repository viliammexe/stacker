/**
 * D1 allows at most **100 bound parameters per query**, which is far lower than
 * SQLite's own 999 and much lower than people expect. A multi-row insert binds
 * `rows × columns` parameters, so a 15-row insert of an 8-column table already
 * fails with "too many SQL variables" — a limit you hit at seed size, not at
 * scale.
 *
 * Chunk by the parameter budget rather than by a round row count, so adding a
 * column to a table cannot silently push an insert over the edge.
 */

/** D1's hard limit. */
export const D1_MAX_BOUND_PARAMS = 100;

/** Headroom for anything the query builder binds beyond the row values. */
const SAFETY_MARGIN = 10;

export function maxRowsPerInsert(columnsPerRow: number): number {
  if (columnsPerRow <= 0) return 1;
  return Math.max(
    1,
    Math.floor((D1_MAX_BOUND_PARAMS - SAFETY_MARGIN) / columnsPerRow),
  );
}

/** Split rows into inserts that stay inside the parameter budget. */
export function chunkForInsert<T>(rows: T[], columnsPerRow: number): T[][] {
  const size = maxRowsPerInsert(columnsPerRow);
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size));
  }
  return chunks;
}

/** Group statements so one `batch()` call stays a sane size. */
export function chunkStatements<T>(statements: T[], perBatch = 20): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < statements.length; i += perBatch) {
    chunks.push(statements.slice(i, i + perBatch));
  }
  return chunks;
}
