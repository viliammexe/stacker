import { isCalendarDate, type CalendarDate } from "@/lib/dates";
import { parseMoneyToCents } from "@/lib/money";
import { normalizeForMatch } from "@/lib/categorization/rules";

/**
 * Turning mapped CSV columns into transactions.
 *
 * The mapper UI decides *which* column is which; this module decides what the
 * values mean. Both halves are needed because no two banks agree on either.
 */

export type ColumnMapping = {
  date: number;
  amount: number;
  description: number;
  /** Some banks split money in and out into two columns instead of signing one. */
  amountOut?: number;
  merchant?: number;
  /** Optional: a bank's own transaction id, used for dedupe on re-import. */
  externalId?: number;
};

export type MappedRow = {
  postedOn: CalendarDate;
  amountCents: number;
  description: string;
  merchant: string | null;
  externalId: string | null;
};

export type RowError = { rowIndex: number; reason: string; raw: string[] };

export type MappingResult = {
  rows: MappedRow[];
  errors: RowError[];
};

/**
 * Parse a date cell.
 *
 * Slovak banks write `DD.MM.YYYY`; some export `YYYY-MM-DD`; Excel round-trips
 * produce `D/M/YYYY`. Day-first is assumed for the slash form because these
 * are European exports — a US-format file would be misread, which is why the
 * mapper UI shows a live preview of the parsed dates before importing.
 */
export function parseDateCell(value: string): CalendarDate | null {
  const text = value.trim();
  if (text === "") return null;

  if (isCalendarDate(text)) return text;

  // Strip a time component if present: "21.08.2026 14:32".
  const datePart = text.split(/[ T]/)[0]!;

  const dotted = datePart.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotted) return pad(dotted[3]!, dotted[2]!, dotted[1]!);

  const slashed = datePart.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashed) return pad(slashed[3]!, slashed[2]!, slashed[1]!);

  const iso = datePart.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return pad(iso[1]!, iso[2]!, iso[3]!);

  const dashed = datePart.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dashed) return pad(dashed[3]!, dashed[2]!, dashed[1]!);

  return null;
}

function pad(year: string, month: string, day: string): CalendarDate | null {
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const candidate = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  // Reject impossible dates like 31.02: round-trip through UTC and compare.
  const probe = new Date(`${candidate}T00:00:00Z`);
  if (Number.isNaN(probe.getTime())) return null;
  if (probe.toISOString().slice(0, 10) !== candidate) return null;
  return candidate;
}

/** Map parsed rows into transactions, collecting per-row failures. */
export function mapRows(
  rows: string[][],
  mapping: ColumnMapping,
): MappingResult {
  const mapped: MappedRow[] = [];
  const errors: RowError[] = [];

  rows.forEach((row, rowIndex) => {
    const rawDate = row[mapping.date] ?? "";
    const postedOn = parseDateCell(rawDate);
    if (!postedOn) {
      errors.push({ rowIndex, reason: "bad_date", raw: row });
      return;
    }

    const amountCents = readAmount(row, mapping);
    if (amountCents === null) {
      errors.push({ rowIndex, reason: "bad_amount", raw: row });
      return;
    }
    if (amountCents === 0) {
      errors.push({ rowIndex, reason: "zero_amount", raw: row });
      return;
    }

    const description = (row[mapping.description] ?? "").trim();
    const merchant =
      mapping.merchant !== undefined ? (row[mapping.merchant] ?? "").trim() : "";
    const externalId =
      mapping.externalId !== undefined
        ? (row[mapping.externalId] ?? "").trim()
        : "";

    mapped.push({
      postedOn,
      amountCents,
      description: description || merchant || "—",
      merchant: merchant || null,
      externalId: externalId || null,
    });
  });

  return { rows: mapped, errors };
}

/**
 * Read the amount, handling both single-signed-column and debit/credit-pair
 * layouts. In the pair layout the "out" column is stored unsigned by the bank,
 * so it is negated here.
 */
function readAmount(row: string[], mapping: ColumnMapping): number | null {
  const inValue = (row[mapping.amount] ?? "").trim();

  if (mapping.amountOut !== undefined) {
    const outValue = (row[mapping.amountOut] ?? "").trim();
    const credit = inValue === "" ? 0 : (parseMoneyToCents(inValue) ?? 0);
    const debit = outValue === "" ? 0 : (parseMoneyToCents(outValue) ?? 0);
    if (credit === 0 && debit === 0) return inValue === "" && outValue === "" ? null : 0;
    return credit - Math.abs(debit);
  }

  if (inValue === "") return null;
  return parseMoneyToCents(inValue);
}

/**
 * Guess a mapping from the header names.
 *
 * Covers the English and Slovak headings the major Slovak banks emit, so the
 * common case is "confirm" rather than "configure". The mapper UI is still
 * there for everything else.
 */
const HEADER_HINTS: Record<keyof ColumnMapping, string[]> = {
  // Order is priority order, best first. "Dátum splatnosti" is a due date, not
  // the date the money moved, so it sits last — it is only right when a file
  // offers nothing better.
  date: [
    "datum",
    "date",
    "datum transakcie",
    "transaction date",
    "datum zauctovania",
    "booking date",
    "posted",
    "value date",
    "datum splatnosti",
  ],
  amount: [
    "suma",
    "amount",
    "ciastka",
    "castka",
    "obrat",
    "value",
    "sum",
    // Credit side of a debit/credit pair.
    "kredit",
    "credit",
    "prijem",
  ],
  amountOut: ["vydaj", "debet", "debit", "withdrawal", "odchod"],
  description: [
    "popis",
    "poznamka",
    "sprava pre prijemcu",
    "detaily",
    "description",
    "details",
    "reference",
    "narrative",
    "ucel platby",
  ],
  merchant: [
    "protistrana",
    "prijemca",
    "nazov prijemcu",
    "obchodnik",
    "counterparty",
    "payee",
    "merchant",
    "name",
  ],
  externalId: ["id transakcie", "referencia", "transaction id", "reference id"],
};

export function guessMapping(headers: string[]): Partial<ColumnMapping> {
  const normalized = headers.map((h) => normalizeForMatch(h));
  const guess: Partial<ColumnMapping> = {};

  for (const [field, hints] of Object.entries(HEADER_HINTS) as [
    keyof ColumnMapping,
    string[],
  ][]) {
    // Walk the hints in priority order rather than the headers, so the best
    // hint wins wherever it appears. Scanning headers first would let "Dátum
    // splatnosti" in column 0 beat the plain "Dátum" in column 1, simply
    // because it came earlier in the file.
    let index = -1;
    for (const hint of hints) {
      const exact = normalized.indexOf(hint);
      if (exact !== -1) {
        index = exact;
        break;
      }
    }
    if (index === -1) {
      for (const hint of hints) {
        const partial = normalized.findIndex((header) => header.includes(hint));
        if (partial !== -1) {
          index = partial;
          break;
        }
      }
    }
    if (index !== -1) guess[field] = index;
  }

  // A debit column only makes sense alongside a credit column; if we matched
  // "debit" but nothing for amount, treat the debit column as the amount.
  if (guess.amount === undefined && guess.amountOut !== undefined) {
    guess.amount = guess.amountOut;
    delete guess.amountOut;
  }

  return guess;
}
