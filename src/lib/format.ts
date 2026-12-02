const LOCALE = "en-GB";

export function formatPrice(cents: number): string {
  return cents === 0 ? "Free" : `${(cents / 100).toFixed(2)} €`;
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
}

export function formatTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone, hour: "2-digit", minute: "2-digit" }).format(instant);
}

export function formatDateTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(instant);
}

/** Formats a calendar date (YYYY-MM-DD). The date has no time zone, so format it as UTC noon. */
export function formatDay(date: string, style: "short" | "long" = "short"): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat(
    LOCALE,
    style === "short"
      ? { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }
      : { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" },
  ).format(d);
}
