import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  compareDates,
  daysBetween,
  daysInMonth,
  eachDay,
  formatDate,
  isCalendarDate,
  startOfDayInstant,
  toCalendarDate,
  today,
} from "@/lib/dates";

describe("toCalendarDate", () => {
  it("uses the target timezone, not UTC", () => {
    // 22:30 UTC is already the next day in Bratislava (UTC+2 in August).
    const instant = new Date("2026-08-21T22:30:00Z");
    expect(toCalendarDate(instant, "Europe/Bratislava")).toBe("2026-08-22");
    expect(toCalendarDate(instant, "UTC")).toBe("2026-08-21");
  });

  it("handles the winter offset too", () => {
    // 23:30 UTC in January is 00:30 next day in Bratislava (UTC+1).
    const instant = new Date("2026-01-15T23:30:00Z");
    expect(toCalendarDate(instant, "Europe/Bratislava")).toBe("2026-01-16");
  });

  it("resolves today in the user's zone", () => {
    const at = new Date("2026-03-01T23:00:00Z");
    expect(today("Europe/Bratislava", at)).toBe("2026-03-02");
  });
});

describe("addDays", () => {
  it("rolls over months and years", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("handles a leap year", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
  });

  it("does not drift across a DST boundary", () => {
    // Europe/Bratislava springs forward on 2026-03-29. A calendar-date walk
    // must still advance exactly one day.
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    // And back again in October.
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
  });
});

describe("addMonths", () => {
  it("advances whole months", () => {
    expect(addMonths("2026-01-15", 1)).toBe("2026-02-15");
    expect(addMonths("2026-01-15", 12)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("clamps a day-31 bill to the end of a short month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-03-31", 1)).toBe("2026-04-30");
  });

  it("supports quarterly and yearly cadences", () => {
    expect(addMonths("2026-01-15", 3)).toBe("2026-04-15");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  });
});

describe("daysBetween / eachDay", () => {
  it("counts whole days, signed", () => {
    expect(daysBetween("2026-08-01", "2026-08-31")).toBe(30);
    expect(daysBetween("2026-08-31", "2026-08-01")).toBe(-30);
    expect(daysBetween("2026-08-01", "2026-08-01")).toBe(0);
  });

  it("counts across a DST change without an off-by-one", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("enumerates an inclusive range", () => {
    expect(eachDay("2026-08-01", "2026-08-04")).toEqual([
      "2026-08-01",
      "2026-08-02",
      "2026-08-03",
      "2026-08-04",
    ]);
    expect(eachDay("2026-08-01", "2026-08-01")).toEqual(["2026-08-01"]);
    // A 30-day horizon is 31 daily balances, today included.
    expect(eachDay("2026-08-01", addDays("2026-08-01", 30))).toHaveLength(31);
  });
});

describe("startOfDayInstant", () => {
  it("is midnight local, in summer time", () => {
    // 2026-08-21 00:00 in Bratislava (UTC+2) == 2026-08-20T22:00Z
    expect(startOfDayInstant("2026-08-21", "Europe/Bratislava").toISOString()).toBe(
      "2026-08-20T22:00:00.000Z",
    );
  });

  it("is midnight local, in winter time", () => {
    // UTC+1 in January
    expect(startOfDayInstant("2026-01-15", "Europe/Bratislava").toISOString()).toBe(
      "2026-01-14T23:00:00.000Z",
    );
  });

  it("round-trips back to the same calendar date", () => {
    for (const date of ["2026-03-29", "2026-10-25", "2026-01-01", "2026-12-31"]) {
      const instant = startOfDayInstant(date, "Europe/Bratislava");
      expect(toCalendarDate(instant, "Europe/Bratislava")).toBe(date);
    }
  });
});

describe("misc", () => {
  it("validates calendar dates", () => {
    expect(isCalendarDate("2026-08-21")).toBe(true);
    expect(isCalendarDate("21.08.2026")).toBe(false);
  });

  it("sorts lexicographically", () => {
    expect(compareDates("2026-01-01", "2026-02-01")).toBe(-1);
    expect(["2026-02-01", "2026-01-01"].sort(compareDates)[0]).toBe("2026-01-01");
  });

  it("knows month lengths", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it("formats DD.MM.YYYY for Slovak (PLAN.md §11)", () => {
    expect(formatDate("2026-08-21", "sk").replace(/[   ]/g, "")).toBe("21.08.2026");
    expect(formatDate("2026-08-21", "en")).toBe("21/08/2026");
  });
});
