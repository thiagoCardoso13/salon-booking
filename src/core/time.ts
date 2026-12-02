/**
 * Time zone helpers built on Intl only (no dependencies).
 * "Local" means wall-clock time in the given IANA time zone.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Offset of the time zone from UTC at the given instant, in milliseconds. */
export function offsetAt(utcMs: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const p of formatterFor(timeZone).formatToParts(new Date(utcMs))) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / MINUTE) * MINUTE;
}

export function parseIsoDate(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new RangeError(`Invalid date "${date}", expected YYYY-MM-DD`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    throw new RangeError(`Invalid date "${date}"`);
  }
  return { y, m, d };
}

/** Day of week of a calendar date: 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(date: string): number {
  const { y, m, d } = parseIsoDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Converts a local date and minutes since local midnight into a UTC instant.
 * - Ambiguous local time (clocks go back): the earlier instant wins.
 * - Nonexistent local time (clocks go forward): moves forward by the gap.
 */
export function localToUtc(date: string, minutesOfDay: number, timeZone: string): Date {
  const { y, m, d } = parseIsoDate(date);
  const asIfUtc = Date.UTC(y, m - 1, d) + minutesOfDay * MINUTE;
  const before = offsetAt(asIfUtc - DAY, timeZone);
  const after = offsetAt(asIfUtc + DAY, timeZone);
  const candidates = [asIfUtc - before, asIfUtc - after];
  const offsets = [before, after];
  const valid = candidates.filter((c, i) => offsetAt(c, timeZone) === offsets[i]);
  if (valid.length > 0) return new Date(Math.min(...valid));
  return new Date(candidates[0]); // gap: use the offset in force before the change
}

/** Local calendar date (YYYY-MM-DD) of an instant in the given time zone. */
export function localDateOf(instant: Date, timeZone: string): string {
  const p: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") p[part.type] = part.value;
  }
  return `${p.year.padStart(4, "0")}-${p.month.padStart(2, "0")}-${p.day.padStart(2, "0")}`;
}

/** Calendar arithmetic on YYYY-MM-DD strings (no time zone involved). */
export function addDays(date: string, days: number): string {
  const { y, m, d } = parseIsoDate(date);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
