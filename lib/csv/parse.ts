/**
 * A CSV reader for bank exports.
 *
 * Written by hand rather than pulled from npm because bank CSVs break the
 * assumptions most parsers make, and the fixes matter more than the parsing:
 *
 *  - **Semicolons.** Slovak and Czech banks export `;`-delimited files,
 *    because their locale uses `,` as the decimal separator. Guessing wrong
 *    turns every row into one column.
 *  - **Preamble junk.** Several banks print "Výpis z účtu", the account
 *    number and a blank line before the header row.
 *  - **BOM.** Excel-produced UTF-8 files start with a byte-order mark that
 *    silently corrupts the first column name.
 *  - **Quoted fields containing the delimiter or newlines**, per RFC 4180.
 */

export type ParsedCsv = {
  headers: string[];
  rows: string[][];
  delimiter: string;
  /** Lines skipped before the header row. */
  skippedLines: number;
};

const CANDIDATE_DELIMITERS = [";", ",", "\t", "|"] as const;

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Guess the delimiter by which candidate yields the most *consistent* column
 * count across the first several lines — not simply the most frequent
 * character. A description field full of commas would win a raw frequency
 * count while producing ragged rows.
 */
export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .slice(0, 20);
  if (lines.length === 0) return ",";

  let best = ",";
  let bestScore = -1;

  for (const delimiter of CANDIDATE_DELIMITERS) {
    const counts = lines.map((line) => splitLine(line, delimiter).length);
    const maxCount = Math.max(...counts);
    if (maxCount < 2) continue;

    const modal = mode(counts);
    const consistency = counts.filter((c) => c === modal).length / counts.length;
    // Favour consistency first, then column count — a file that splits into 6
    // stable columns beats one that splits into 9 ragged ones.
    const score = consistency * 100 + modal;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }

  return best;
}

function mode(values: number[]): number {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = values[0] ?? 0;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && value > best)) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** Split one line, honouring quotes and doubled escaped quotes. */
function splitLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

/** Full parse, handling quoted fields that span newlines. */
function splitRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      record.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      // Consume CRLF as one break.
      if (char === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  return records;
}

/**
 * Find the header row: the first line whose column count matches the modal
 * count of the rows after it. That skips a bank's "Výpis z účtu" preamble
 * without needing to recognise any particular bank's wording.
 */
function findHeaderIndex(records: string[][]): number {
  const nonEmpty = records
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => record.some((field) => field.trim() !== ""));

  if (nonEmpty.length === 0) return 0;

  const widths = nonEmpty.map(({ record }) => record.length);
  const modal = mode(widths);

  const header = nonEmpty.find(
    ({ record }) =>
      record.length === modal && record.filter((f) => f.trim() !== "").length >= 2,
  );

  return header?.index ?? nonEmpty[0]!.index;
}

export function parseCsv(input: string): ParsedCsv {
  const text = stripBom(input);
  const delimiter = detectDelimiter(text);
  const records = splitRecords(text, delimiter);
  const headerIndex = findHeaderIndex(records);

  const headerRecord = records[headerIndex] ?? [];
  const headers = headerRecord.map((field, i) => {
    const name = field.trim();
    // A blank header still needs a stable handle for the mapper UI.
    return name === "" ? `Column ${i + 1}` : name;
  });

  const rows = records
    .slice(headerIndex + 1)
    .filter((record) => record.some((field) => field.trim() !== ""))
    // Ragged rows are padded rather than dropped: a trailing empty column is
    // common and losing the row would lose a real transaction.
    .map((record) => {
      const padded = [...record];
      while (padded.length < headers.length) padded.push("");
      return padded.slice(0, headers.length);
    });

  return { headers, rows, delimiter, skippedLines: headerIndex };
}
