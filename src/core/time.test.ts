import { describe, expect, it } from "vitest";
import { addDays, localDateOf, localToUtc, offsetAt, parseIsoDate, weekdayOf } from "./time";

const MADRID = "Europe/Madrid";

describe("offsetAt", () => {
  it("is +1h in winter and +2h in summer", () => {
    expect(offsetAt(Date.parse("2026-12-07T12:00:00Z"), MADRID)).toBe(3_600_000);
    expect(offsetAt(Date.parse("2026-07-07T12:00:00Z"), MADRID)).toBe(7_200_000);
  });
});

describe("localToUtc", () => {
  it("converts winter and summer wall time", () => {
    expect(localToUtc("2026-12-07", 9 * 60, MADRID).toISOString()).toBe("2026-12-07T08:00:00.000Z");
    expect(localToUtc("2026-07-07", 9 * 60, MADRID).toISOString()).toBe("2026-07-07T07:00:00.000Z");
  });

  it("picks the earlier instant when the local time happens twice (clocks go back)", () => {
    // 2026-10-25 03:00 CEST -> 02:00 CET, so 02:30 exists twice.
    expect(localToUtc("2026-10-25", 2 * 60 + 30, MADRID).toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it("moves forward when the local time does not exist (clocks go forward)", () => {
    // 2026-03-29 02:00 CET -> 03:00 CEST, so 02:30 does not exist.
    expect(localToUtc("2026-03-29", 2 * 60 + 30, MADRID).toISOString()).toBe("2026-03-29T01:30:00.000Z");
  });

  it("handles a zone west of UTC", () => {
    expect(localToUtc("2026-12-07", 9 * 60, "America/New_York").toISOString()).toBe("2026-12-07T14:00:00.000Z");
  });
});

describe("dates", () => {
  it("finds the weekday", () => {
    expect(weekdayOf("2026-12-07")).toBe(1);
    expect(weekdayOf("2026-03-29")).toBe(0);
  });

  it("rejects malformed and impossible dates", () => {
    expect(() => parseIsoDate("2026-2-3")).toThrow(RangeError);
    expect(() => parseIsoDate("2026-02-30")).toThrow(RangeError);
  });
});

describe("localDateOf and addDays", () => {
  it("uses the local date, not the UTC date", () => {
    // 23:30 UTC on Dec 7 is already Dec 8 in Madrid (UTC+1).
    expect(localDateOf(new Date("2026-12-07T23:30:00Z"), MADRID)).toBe("2026-12-08");
    expect(localDateOf(new Date("2026-12-07T22:30:00Z"), MADRID)).toBe("2026-12-07");
  });

  it("adds days across month, year and leap boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
