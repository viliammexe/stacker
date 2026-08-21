import { describe, expect, it } from "vitest";

import { detectDelimiter, parseCsv, stripBom } from "@/lib/csv/parse";
import { guessMapping, mapRows, parseDateCell } from "@/lib/csv/mapping";

describe("detectDelimiter", () => {
  it("picks semicolon for a Slovak-style export", () => {
    const csv = "Dátum;Suma;Popis\n21.08.2026;-12,50;TESCO\n22.08.2026;-8,90;LIDL";
    expect(detectDelimiter(csv)).toBe(";");
  });

  it("picks comma for an English-style export", () => {
    const csv = "Date,Amount,Description\n2026-08-21,-12.50,TESCO";
    expect(detectDelimiter(csv)).toBe(",");
  });

  it("is not fooled by commas inside a semicolon file's amounts", () => {
    // Every amount contains a comma; frequency counting would pick "," here.
    const csv = [
      "Dátum;Suma;Popis",
      "21.08.2026;-12,50;Nákup potravín, Bratislava",
      "22.08.2026;-8,90;Kaviareň, centrum",
      "23.08.2026;-31,20;Lekáreň, Ružinov",
    ].join("\n");
    expect(detectDelimiter(csv)).toBe(";");
  });

  it("handles tabs", () => {
    expect(detectDelimiter("Date\tAmount\n2026-08-21\t-1.00")).toBe("\t");
  });
});

describe("parseCsv", () => {
  it("parses a simple file", () => {
    const { headers, rows } = parseCsv(
      "Date,Amount,Description\n2026-08-21,-12.50,TESCO\n2026-08-22,-8.90,LIDL",
    );
    expect(headers).toEqual(["Date", "Amount", "Description"]);
    expect(rows).toEqual([
      ["2026-08-21", "-12.50", "TESCO"],
      ["2026-08-22", "-8.90", "LIDL"],
    ]);
  });

  it("strips a UTF-8 BOM so the first header is not corrupted", () => {
    const { headers } = parseCsv("﻿Date,Amount\n2026-08-21,-1.00");
    expect(headers[0]).toBe("Date");
    expect(stripBom("﻿x")).toBe("x");
  });

  it("skips a bank preamble before the header row", () => {
    const csv = [
      "Výpis z účtu",
      "Číslo účtu: SK89 0200 0000 0000 0000 0000",
      "",
      "Dátum;Suma;Popis",
      "21.08.2026;-12,50;TESCO",
      "22.08.2026;-8,90;LIDL",
    ].join("\n");
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(["Dátum", "Suma", "Popis"]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.skippedLines).toBeGreaterThan(0);
  });

  it("honours quoted fields containing the delimiter", () => {
    const { rows } = parseCsv('Date,Amount,Description\n2026-08-21,-12.50,"TESCO, Bratislava"');
    expect(rows[0]![2]).toBe("TESCO, Bratislava");
  });

  it("handles escaped quotes and embedded newlines", () => {
    const { rows } = parseCsv(
      'Date,Description\n2026-08-21,"He said ""hi""\nsecond line"',
    );
    expect(rows[0]![1]).toBe('He said "hi"\nsecond line');
  });

  it("handles CRLF line endings", () => {
    const { rows } = parseCsv("Date,Amount\r\n2026-08-21,-1.00\r\n2026-08-22,-2.00\r\n");
    expect(rows).toHaveLength(2);
  });

  it("pads ragged rows instead of dropping them", () => {
    const { rows } = parseCsv("Date,Amount,Description\n2026-08-21,-1.00");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(["2026-08-21", "-1.00", ""]);
  });

  it("names blank header columns so the mapper can address them", () => {
    const { headers } = parseCsv("Date,,Amount\n2026-08-21,x,-1.00");
    expect(headers[1]).toBe("Column 2");
  });
});

describe("parseDateCell", () => {
  it("reads the Slovak dotted format", () => {
    expect(parseDateCell("21.08.2026")).toBe("2026-08-21");
    expect(parseDateCell("1.9.2026")).toBe("2026-09-01");
  });

  it("reads ISO", () => {
    expect(parseDateCell("2026-08-21")).toBe("2026-08-21");
  });

  it("reads day-first slashes and dashes", () => {
    expect(parseDateCell("21/08/2026")).toBe("2026-08-21");
    expect(parseDateCell("21-08-2026")).toBe("2026-08-21");
  });

  it("ignores a trailing time component", () => {
    expect(parseDateCell("21.08.2026 14:32")).toBe("2026-08-21");
  });

  it("rejects impossible and unparseable dates", () => {
    expect(parseDateCell("31.02.2026")).toBeNull();
    expect(parseDateCell("not a date")).toBeNull();
    expect(parseDateCell("")).toBeNull();
  });
});

describe("mapRows", () => {
  const mapping = { date: 0, amount: 1, description: 2 };

  it("maps a Slovak-formatted file", () => {
    const result = mapRows(
      [
        ["21.08.2026", "-12,50", "TESCO"],
        ["22.08.2026", "1 234,56", "MZDA"],
      ],
      mapping,
    );
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        postedOn: "2026-08-21",
        amountCents: -1250,
        description: "TESCO",
        merchant: null,
        externalId: null,
      },
      {
        postedOn: "2026-08-22",
        amountCents: 123456,
        description: "MZDA",
        merchant: null,
        externalId: null,
      },
    ]);
  });

  it("collects bad rows instead of failing the whole import", () => {
    const result = mapRows(
      [
        ["21.08.2026", "-12,50", "TESCO"],
        ["nonsense", "-8,90", "LIDL"],
        ["23.08.2026", "not money", "BILLA"],
      ],
      mapping,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.errors.map((e) => e.reason)).toEqual(["bad_date", "bad_amount"]);
  });

  it("combines separate debit and credit columns", () => {
    const result = mapRows(
      [
        ["21.08.2026", "", "TESCO", "12,50"],
        ["22.08.2026", "1 500,00", "MZDA", ""],
      ],
      { date: 0, amount: 1, description: 2, amountOut: 3 },
    );
    expect(result.rows.map((r) => r.amountCents)).toEqual([-1250, 150000]);
  });

  it("falls back to the merchant when the description is empty", () => {
    const result = mapRows(
      [["21.08.2026", "-12,50", "", "Tesco Stores"]],
      { date: 0, amount: 1, description: 2, merchant: 3 },
    );
    expect(result.rows[0]!.description).toBe("Tesco Stores");
    expect(result.rows[0]!.merchant).toBe("Tesco Stores");
  });
});

describe("guessMapping", () => {
  it("recognises Slovak headers", () => {
    expect(guessMapping(["Dátum", "Suma", "Popis"])).toMatchObject({
      date: 0,
      amount: 1,
      description: 2,
    });
  });

  it("recognises English headers", () => {
    expect(guessMapping(["Date", "Amount", "Description"])).toMatchObject({
      date: 0,
      amount: 1,
      description: 2,
    });
  });

  it("prefers an exact header over a longer one containing it", () => {
    const guess = guessMapping(["Dátum splatnosti", "Dátum", "Suma", "Popis"]);
    expect(guess.date).toBe(1);
  });

  it("finds a debit/credit pair", () => {
    const guess = guessMapping(["Dátum", "Kredit", "Debet", "Popis"]);
    expect(guess.amountOut).toBe(2);
  });

  it("promotes a lone debit column to the amount column", () => {
    const guess = guessMapping(["Date", "Debit", "Description"]);
    expect(guess.amount).toBe(1);
    expect(guess.amountOut).toBeUndefined();
  });

  it("returns nothing recognisable for unknown headers", () => {
    expect(guessMapping(["a", "b", "c"])).toEqual({});
  });
});
