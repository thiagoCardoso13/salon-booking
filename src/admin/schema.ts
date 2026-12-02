import { z } from "zod";
import { hm, normalizeIntervals, type Interval, type WeeklyHours } from "@/core/availability";
import { parseIsoDate } from "@/core/time";

/** "25", "25.5" or "25,50" to cents. Returns null for anything else. */
export function parseEuros(input: string): number | null {
  const n = input.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(n)) return null;
  return Math.round(Number(n) * 100);
}

export const serviceFormSchema = z.object({
  name: z.string().trim().min(2, "Service name needs at least 2 characters").max(60, "Service name is too long"),
  durationMin: z.coerce
    .number("Enter the duration in minutes")
    .int("Duration must be a whole number of minutes")
    .min(5, "Duration must be at least 5 minutes")
    .max(480, "Duration can be 8 hours at most")
    .refine((n) => n % 5 === 0, "Use multiples of 5 minutes"),
  price: z.string().transform((v, ctx) => {
    const cents = parseEuros(v);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Enter a price like 25 or 25.50" });
      return z.NEVER;
    }
    return cents;
  }),
});

export const professionalFormSchema = z.object({
  name: z.string().trim().min(2, "Name needs at least 2 characters").max(60, "Name is too long"),
  serviceIds: z.array(z.uuid()).min(1, "Pick at least one service"),
});

export const dayOffSchema = z.string().refine((v) => {
  try {
    parseIsoDate(v);
    return true;
  } catch {
    return false;
  }
}, "Pick a valid date");

/** Monday first, as people read a week. Values are JS weekday numbers (0 = Sunday). */
export const WEEK: { weekday: number; name: string }[] = [
  { weekday: 1, name: "Monday" },
  { weekday: 2, name: "Tuesday" },
  { weekday: 3, name: "Wednesday" },
  { weekday: 4, name: "Thursday" },
  { weekday: 5, name: "Friday" },
  { weekday: 6, name: "Saturday" },
  { weekday: 0, name: "Sunday" },
];

export const BLOCKS_PER_DAY = 2;

export const hoursField = (weekday: number, block: number, edge: "start" | "end") => `d${weekday}b${block}${edge}`;

/** Reads the weekly hours form: up to two time blocks per day, an empty pair means no block. */
export function parseHoursForm(data: { get(name: string): FormDataEntryValue | null }): {
  hours: WeeklyHours;
  errors: string[];
} {
  const hours: WeeklyHours = {};
  const errors: string[] = [];
  for (const { weekday, name } of WEEK) {
    const blocks: Interval[] = [];
    for (let b = 1; b <= BLOCKS_PER_DAY; b++) {
      const start = String(data.get(hoursField(weekday, b, "start")) ?? "").trim();
      const end = String(data.get(hoursField(weekday, b, "end")) ?? "").trim();
      if (!start && !end) continue;
      if (!start || !end) {
        errors.push(`${name}: fill both the start and the end time`);
        continue;
      }
      try {
        const interval = { start: hm(start), end: hm(end) };
        if (interval.end <= interval.start) errors.push(`${name}: the end must be after the start`);
        else blocks.push(interval);
      } catch {
        errors.push(`${name}: use times like 09:00`);
      }
    }
    if (blocks.length > 0) hours[weekday] = normalizeIntervals(blocks);
  }
  return { hours, errors };
}

export function formatHm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
