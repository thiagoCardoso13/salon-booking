import { describe, expect, it } from "vitest";
import {
  type Booking,
  type WeeklyHours,
  computeSlots,
  hm,
  normalizeIntervals,
} from "./availability";

const TZ = "Europe/Madrid";
const MONDAY = "2026-12-07"; // CET, UTC+1
const MIN = 60_000;

const weekdayHours: WeeklyHours = {
  1: [
    { start: hm("09:00"), end: hm("13:00") },
    { start: hm("15:00"), end: hm("18:00") },
  ],
};

const iso = (slots: Date[]) => slots.map((s) => s.toISOString().slice(11, 16));

function base(over: Partial<Parameters<typeof computeSlots>[0]> = {}) {
  return computeSlots({
    date: MONDAY,
    timeZone: TZ,
    weeklyHours: weekdayHours,
    bookings: [],
    durationMin: 60,
    stepMin: 60,
    ...over,
  });
}

describe("computeSlots", () => {
  it("lists slots inside each working interval and skips the break", () => {
    // Local 09-13 and 15-18 are 08-12 and 14-17 UTC.
    expect(iso(base())).toEqual(["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00"]);
  });

  it("returns nothing on days without hours, days off, or weekday not configured", () => {
    expect(base({ date: "2026-12-08" })).toEqual([]);
    expect(base({ daysOff: [MONDAY] })).toEqual([]);
  });

  it("only offers slots where the whole service fits", () => {
    expect(iso(base({ durationMin: 90, stepMin: 30 }))).toEqual([
      "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "14:00", "14:30", "15:00", "15:30",
    ]);
  });

  it("removes slots that overlap an existing booking", () => {
    const booking: Booking = {
      start: new Date("2026-12-07T09:00:00Z"),
      end: new Date("2026-12-07T10:00:00Z"),
    };
    expect(iso(base({ bookings: [booking] }))).toEqual(["08:00", "10:00", "11:00", "14:00", "15:00", "16:00"]);
  });

  it("treats back-to-back bookings as free (end is exclusive)", () => {
    const booking: Booking = {
      start: new Date("2026-12-07T08:00:00Z"),
      end: new Date("2026-12-07T09:00:00Z"),
    };
    expect(iso(base({ bookings: [booking] }))).toContain("09:00");
  });

  it("applies the buffer after every booking and after the new service", () => {
    const booking: Booking = {
      start: new Date("2026-12-07T09:00:00Z"),
      end: new Date("2026-12-07T10:00:00Z"),
    };
    // Booking blocks until 10:15. A new 60 min service plus buffer needs 75 min free.
    const slots = iso(base({ bookings: [booking], bufferMin: 15, stepMin: 15 }));
    expect(slots).not.toContain("08:00"); // 08:00-09:15 runs into the booking
    expect(slots).not.toContain("10:00"); // inside the booking's buffer
    expect(slots[0]).toBe("10:15");
  });

  it("hides slots before now plus the minimum notice", () => {
    const slots = iso(
      base({ now: new Date("2026-12-07T08:30:00Z"), minNoticeMin: 60 }),
    );
    expect(slots[0]).toBe("10:00");
  });

  it("merges overlapping intervals instead of duplicating slots", () => {
    const slots = iso(
      base({
        weeklyHours: { 1: [{ start: hm("09:00"), end: hm("11:00") }, { start: hm("10:00"), end: hm("12:00") }] },
      }),
    );
    expect(slots).toEqual(["08:00", "09:00", "10:00"]);
  });

  it("rejects invalid input", () => {
    expect(() => base({ durationMin: 0 })).toThrow(RangeError);
    expect(() => base({ stepMin: 0 })).toThrow(RangeError);
    expect(() => base({ bufferMin: -5 })).toThrow(RangeError);
    expect(() => base({ date: "2026-13-01" })).toThrow(RangeError);
  });
});

describe("daylight saving time", () => {
  const night: WeeklyHours = { 0: [{ start: hm("00:00"), end: hm("06:00") }] };
  const run = (date: string) =>
    computeSlots({ date, timeZone: TZ, weeklyHours: night, bookings: [], durationMin: 60, stepMin: 60 });

  it("has one slot fewer on the day clocks go forward (5 real hours)", () => {
    expect(run("2026-03-29")).toHaveLength(5);
  });

  it("has one slot more on the day clocks go back (7 real hours)", () => {
    expect(run("2026-10-25")).toHaveLength(7);
  });

  it("has the normal count on a regular Sunday", () => {
    expect(run("2026-12-06")).toHaveLength(6);
  });

  it("keeps slots strictly increasing and unique on DST days", () => {
    for (const date of ["2026-03-29", "2026-10-25"]) {
      const times = run(date).map((s) => s.getTime());
      expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
    }
  });
});

describe("normalizeIntervals", () => {
  it("sorts and merges touching intervals", () => {
    expect(normalizeIntervals([{ start: 600, end: 700 }, { start: 540, end: 600 }])).toEqual([{ start: 540, end: 700 }]);
  });

  it("rejects empty or out-of-range intervals", () => {
    expect(() => normalizeIntervals([{ start: 600, end: 600 }])).toThrow(RangeError);
    expect(() => normalizeIntervals([{ start: 0, end: 1500 }])).toThrow(RangeError);
  });
});

describe("hm", () => {
  it("parses HH:MM and rejects garbage", () => {
    expect(hm("09:30")).toBe(570);
    expect(() => hm("9:30")).toThrow(RangeError);
    expect(() => hm("24:00")).toThrow(RangeError);
  });
});

describe("no overlaps (randomized, seeded)", () => {
  // Small deterministic PRNG so failures are reproducible.
  function rng(seed: number) {
    return () => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    };
  }

  it("never offers a slot that collides with a booking, and booking a slot removes it", () => {
    const rand = rng(42);
    for (let round = 0; round < 200; round++) {
      const durationMin = [15, 30, 45, 60, 90][Math.floor(rand() * 5)];
      const bufferMin = [0, 5, 10, 15][Math.floor(rand() * 4)];
      const stepMin = [5, 15, 30][Math.floor(rand() * 3)];
      const bookings: Booking[] = [];

      for (let i = 0; i < 6; i++) {
        const q = { date: MONDAY, timeZone: TZ, weeklyHours: weekdayHours, bookings, durationMin, bufferMin, stepMin };
        const slots = computeSlots(q);
        for (const s of slots) {
          const end = s.getTime() + (durationMin + bufferMin) * MIN;
          for (const b of bookings) {
            const bEnd = b.end.getTime() + bufferMin * MIN;
            expect(s.getTime() < bEnd && b.start.getTime() < end).toBe(false);
          }
        }
        if (slots.length === 0) break;
        const pick = slots[Math.floor(rand() * slots.length)];
        bookings.push({ start: pick, end: new Date(pick.getTime() + durationMin * MIN) });
        const after = computeSlots({ ...q, bookings });
        expect(after.map((d) => d.getTime())).not.toContain(pick.getTime());
        expect(after.length).toBeLessThan(slots.length);
      }
    }
  });
});
