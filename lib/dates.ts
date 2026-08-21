import { INTL_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * Date helpers (PLAN.md §12.5 flags timezone edge cases as must-test).
 *
 * The forecast is a *calendar* projection: "the rent leaves on the 15th" is a
 * statement about the user's local calendar, not about a UTC instant. So the
 * engine works in `CalendarDate` (a `YYYY-MM-DD` string) and only converts to
 * an instant at the storage boundary. That keeps a bill due on the 1st from
 * sliding into the 31st for a user east of UTC.
 */

export const DEFAULT_TIMEZONE = "Europe/Bratislava";

/** A calendar day with no time or zone: `YYYY-MM-DD`. */
export type CalendarDate = string;

const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns a plain boolean rather than a `value is CalendarDate` predicate.
 * `CalendarDate` is an alias for `string`, so a predicate would narrow the
 * *false* branch to `never` and break any code that keeps using the string
 * after a failed check.
 */
export function isCalendarDate(value: string): boolean {
  return CALENDAR_DATE_RE.test(value);
}

/** The calendar date an instant falls on, in the given timezone. */
export function toCalendarDate(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): CalendarDate {
  // `en-CA` formats as YYYY-MM-DD, which is exactly the shape we want.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Today's calendar date in the given timezone. */
export function today(
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): CalendarDate {
  return toCalendarDate(now, timeZone);
}

export function parseCalendarDate(date: CalendarDate): {
  year: number;
  month: number;
  day: number;
} {
  if (!isCalendarDate(date)) {
    throw new TypeError(`Not a calendar date: ${date}`);
  }
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return { year, month, day };
}

function fromParts(year: number, month: number, day: number): CalendarDate {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toISOString().slice(0, 10);
}

/** Add days to a calendar date. Handles month and year rollover. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const { year, month, day } = parseCalendarDate(date);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Add months, clamping the day to the end of the target month.
 *
 * A bill due on the 31st recurs on the 28th/29th in February rather than
 * spilling into March, which is how banks actually schedule standing orders.
 */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const { year, month, day } = parseCalendarDate(date);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = daysInMonth(targetYear, normalizedMonth + 1);
  return fromParts(targetYear, normalizedMonth + 1, Math.min(day, lastDay));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Whole days from `a` to `b`. Negative when `b` precedes `a`. */
export function daysBetween(a: CalendarDate, b: CalendarDate): number {
  const pa = parseCalendarDate(a);
  const pb = parseCalendarDate(b);
  const ms =
    Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day);
  return Math.round(ms / 86_400_000);
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive range of calendar dates. */
export function eachDay(from: CalendarDate, to: CalendarDate): CalendarDate[] {
  const out: CalendarDate[] = [];
  for (let d = from; compareDates(d, to) <= 0; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

/**
 * Midnight at the start of a calendar date, in the given timezone.
 *
 * Used when persisting a calendar date as a unix timestamp. Resolves the
 * zone's UTC offset *on that date*, so it stays correct across DST changes.
 */
export function startOfDayInstant(
  date: CalendarDate,
  timeZone: string = DEFAULT_TIMEZONE,
): Date {
  const { year, month, day } = parseCalendarDate(date);
  const naiveUtc = Date.UTC(year, month - 1, day);
  // Offset can shift by an hour across DST, so measure it twice: once with a
  // naive guess, then again at the corrected instant.
  let offset = timeZoneOffsetMs(new Date(naiveUtc), timeZone);
  offset = timeZoneOffsetMs(new Date(naiveUtc - offset), timeZone);
  return new Date(naiveUtc - offset);
}

/** Milliseconds a timezone is ahead of UTC at the given instant. */
export function timeZoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);

  // `hour` comes back as 24 at midnight under hour12:false in some engines.
  const hour = get("hour") % 24;
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second"),
  );
  // Round away the sub-second remainder: real UTC offsets are whole minutes.
  return Math.round((asUtc - at.getTime()) / 60_000) * 60_000;
}

/** Unix seconds ⇄ Date, matching the INTEGER timestamps in the schema. */
export function toUnixSeconds(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

export function fromUnixSeconds(seconds: number): Date {
  return new Date(seconds * 1000);
}

/** `DD.MM.YYYY` for sk, `DD/MM/YYYY` for en (PLAN.md §11). */
export function formatDate(date: CalendarDate, locale: Locale): string {
  const { year, month, day } = parseCalendarDate(date);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** `15 August` / `15. augusta` — for chart ticks and bill rows. */
export function formatDayMonth(date: CalendarDate, locale: Locale): string {
  const { year, month, day } = parseCalendarDate(date);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
