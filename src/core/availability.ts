import { localToUtc, parseIsoDate, weekdayOf } from "./time";

const MINUTE = 60_000;

/** Working interval in minutes since local midnight, end exclusive. */
export interface Interval {
  start: number;
  end: number;
}

/** Index 0 = Sunday ... 6 = Saturday. Gaps between intervals are breaks. */
export type WeeklyHours = Partial<Record<number, Interval[]>>;

export interface Booking {
  start: Date;
  end: Date;
}

export interface SlotQuery {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** IANA time zone of the business, for example Europe/Madrid. */
  timeZone: string;
  weeklyHours: WeeklyHours;
  /** Local dates (YYYY-MM-DD) with no availability. */
  daysOff?: readonly string[];
  /** Existing bookings of this professional. */
  bookings: readonly Booking[];
  durationMin: number;
  /** Cleaning or rest time after every booking. Default 0. */
  bufferMin?: number;
  /** Distance between candidate start times. Default 15. */
  stepMin?: number;
  /** Current instant, used with minNoticeMin. */
  now?: Date;
  /** Slots starting earlier than now + minNoticeMin are hidden. Default 0. */
  minNoticeMin?: number;
}

/** "09:30" -> 570 */
export function hm(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new RangeError(`Invalid time "${value}", expected HH:MM`);
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Sorts intervals and merges the ones that touch or overlap. Rejects empty ones. */
export function normalizeIntervals(intervals: readonly Interval[]): Interval[] {
  for (const i of intervals) {
    if (!(i.start >= 0 && i.end <= 24 * 60 && i.start < i.end)) {
      throw new RangeError(`Invalid interval ${i.start}-${i.end}`);
    }
  }
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/**
 * Free start times (UTC instants) for one professional on one local date.
 *
 * A slot is free when the whole service fits inside one working interval and
 * [start, start + duration + buffer) does not overlap any booking, where each
 * booking also blocks its own buffer.
 */
export function computeSlots(q: SlotQuery): Date[] {
  const { durationMin, bufferMin = 0, stepMin = 15, minNoticeMin = 0 } = q;
  if (!(durationMin > 0)) throw new RangeError("durationMin must be positive");
  if (!(stepMin > 0)) throw new RangeError("stepMin must be positive");
  if (bufferMin < 0) throw new RangeError("bufferMin must not be negative");
  parseIsoDate(q.date);

  if (q.daysOff?.includes(q.date)) return [];

  const intervals = normalizeIntervals(q.weeklyHours[weekdayOf(q.date)] ?? []);
  const earliest = q.now ? q.now.getTime() + minNoticeMin * MINUTE : -Infinity;
  const blocked = q.bookings.map((b) => ({
    start: b.start.getTime(),
    end: b.end.getTime() + bufferMin * MINUTE,
  }));

  const slots: Date[] = [];
  for (const interval of intervals) {
    const open = localToUtc(q.date, interval.start, q.timeZone).getTime();
    const close = localToUtc(q.date, interval.end, q.timeZone).getTime();
    for (let t = open; t + durationMin * MINUTE <= close; t += stepMin * MINUTE) {
      if (t < earliest) continue;
      const occupiedEnd = t + (durationMin + bufferMin) * MINUTE;
      if (blocked.some((b) => t < b.end && b.start < occupiedEnd)) continue;
      slots.push(new Date(t));
    }
  }
  return slots;
}
