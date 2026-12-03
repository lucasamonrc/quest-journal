import { describe, expect, it } from "vitest";
import { isWeekStart, weekStartUTC } from "../../src/domain/week";

describe("weekStartUTC", () => {
  it.each([
    ["2026-11-22T00:00:00Z", "2026-11-22"], // Sunday midnight is its own week start
    ["2026-11-28T23:59:59Z", "2026-11-22"], // last second of Saturday
    ["2026-11-29T00:00:00Z", "2026-11-29"], // rollover instant
    ["2026-12-31T12:00:00Z", "2026-12-27"], // across a month
    ["2027-01-02T08:00:00Z", "2026-12-27"], // across a year
  ])("%s → %s", (iso, expected) => {
    expect(weekStartUTC(new Date(iso))).toBe(expected);
  });

  it("ignores the local time zone offset", () => {
    // 2026-11-29T02:00+05:00 is still Saturday in UTC.
    expect(weekStartUTC(new Date("2026-11-29T02:00:00+05:00"))).toBe("2026-11-22");
  });
});

describe("isWeekStart", () => {
  it.each([
    ["2026-11-22", true],
    ["2026-11-23", false],
    ["2026-02-30", false],
    ["2026-1-4", false],
    ["not-a-date", false],
  ])("%s → %s", (input, expected) => {
    expect(isWeekStart(input)).toBe(expected);
  });
});
