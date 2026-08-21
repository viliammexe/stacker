import { INTL_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * Money handling (PLAN.md §8).
 *
 * Every amount in the database is an integer number of minor units ("cents"),
 * because binary floats cannot represent 0.10 and personal finance is exactly
 * the domain where a rounding drift of a cent per row is noticed.
 *
 * Rules:
 *  - Parse user input to cents at the edge, format back to a string at render.
 *  - Never do arithmetic on the formatted value.
 *  - Never store a converted amount; convert at display time only.
 */

/** Currencies whose minor unit is not 1/100. Extend as needed. */
const MINOR_UNIT_EXPONENT: Record<string, number> = {
  JPY: 0,
  KRW: 0,
  ISK: 0,
};

export function minorUnitExponent(currency: string): number {
  return MINOR_UNIT_EXPONENT[currency.toUpperCase()] ?? 2;
}

/**
 * Format integer cents for display.
 *
 * `sk` renders `1 234,56 €` (narrow no-break space, trailing symbol) and
 * `en` renders `€1,234.56` — both straight out of Intl, no hand-rolled
 * string surgery.
 */
export function formatMoney(
  cents: number,
  currency: string,
  locale: Locale,
  options: { signDisplay?: Intl.NumberFormatOptions["signDisplay"] } = {},
): string {
  const exponent = minorUnitExponent(currency);
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "currency",
    currency,
    signDisplay: options.signDisplay ?? "auto",
  }).format(cents / 10 ** exponent);
}

/** Compact form for chart axes: `1,2 tis. €` / `€1.2K`. */
export function formatMoneyCompact(
  cents: number,
  currency: string,
  locale: Locale,
): string {
  const exponent = minorUnitExponent(currency);
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 10 ** exponent);
}

/**
 * Parse a user-typed amount into integer cents.
 *
 * Accepts both decimal separators and thousands separators, because a Slovak
 * user types `1 234,56` and the same person pasting from a bank export may
 * well produce `1,234.56`. Returns null when the input is not a number.
 *
 * Disambiguation: when both `.` and `,` appear, the *last* one is the decimal
 * separator. When only one appears and it is followed by exactly three digits
 * with no other separator, it is treated as a thousands separator (`1,234`
 * is 1234, not 1.234) — except when it is followed by 1-2 digits, which can
 * only be a decimal (`1,5`).
 */
export function parseMoneyToCents(input: string, currency = "EUR"): number | null {
  const exponent = minorUnitExponent(currency);
  // Strip currency symbols, letters and every kind of space (incl. NBSP/NNBSP).
  const cleaned = input
    .replace(/[\p{Sc}\p{L}]/gu, "")
    .replace(/[\s   ]/g, "")
    .trim();

  if (cleaned === "" || !/^[-+]?[\d.,]+$/.test(cleaned)) return null;

  const negative = cleaned.startsWith("-");
  const digitsAndSeps = cleaned.replace(/^[-+]/, "");

  const lastComma = digitsAndSeps.lastIndexOf(",");
  const lastDot = digitsAndSeps.lastIndexOf(".");

  let decimalSep: "," | "." | null = null;
  if (lastComma !== -1 && lastDot !== -1) {
    decimalSep = lastComma > lastDot ? "," : ".";
  } else if (lastComma !== -1 || lastDot !== -1) {
    const sep = lastComma !== -1 ? "," : ".";
    const idx = lastComma !== -1 ? lastComma : lastDot;
    const trailing = digitsAndSeps.length - idx - 1;
    const occurrences = digitsAndSeps.split(sep).length - 1;
    // A single separator with exactly 3 trailing digits is ambiguous; treat it
    // as a grouping separator, matching how bank exports are written.
    decimalSep = occurrences === 1 && trailing !== 3 ? sep : null;
  }

  let integerPart: string;
  let fractionPart = "";
  if (decimalSep) {
    const idx = digitsAndSeps.lastIndexOf(decimalSep);
    integerPart = digitsAndSeps.slice(0, idx).replace(/[.,]/g, "");
    fractionPart = digitsAndSeps.slice(idx + 1).replace(/[.,]/g, "");
  } else {
    integerPart = digitsAndSeps.replace(/[.,]/g, "");
  }

  if (!/^\d*$/.test(integerPart) || !/^\d*$/.test(fractionPart)) return null;
  if (integerPart === "" && fractionPart === "") return null;

  // Pad or round the fraction to the currency's minor-unit precision.
  const fraction = fractionPart.padEnd(exponent + 1, "0");
  const kept = fraction.slice(0, exponent);
  const nextDigit = Number(fraction[exponent] ?? "0");

  let cents = Number(integerPart || "0") * 10 ** exponent + Number(kept || "0");
  if (nextDigit >= 5) cents += 1; // round half up on the absolute value
  if (!Number.isSafeInteger(cents)) return null;

  return negative ? -cents : cents;
}

/** Cents → a plain decimal number. Display and export only, never storage. */
export function centsToDecimal(cents: number, currency = "EUR"): number {
  return cents / 10 ** minorUnitExponent(currency);
}

/** Decimal → cents. Rounds half away from zero. */
export function decimalToCents(amount: number, currency = "EUR"): number {
  const factor = 10 ** minorUnitExponent(currency);
  return Math.sign(amount) * Math.round(Math.abs(amount) * factor);
}

export function isNegative(cents: number): boolean {
  return cents < 0;
}
