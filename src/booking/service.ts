import { computeSlots } from "@/core/availability";
import { addDays, localDateOf, localToUtc } from "@/core/time";
import {
  NotFoundError,
  SlotTakenError,
  type BookingRecord,
  type Professional,
  type Service,
  type Store,
} from "@/store/types";
import type { BusinessConfig } from "./config";

const MINUTE = 60_000;

interface Context {
  service: Service;
  professional: Professional;
}

async function loadContext(store: Store, professionalId: string, serviceId: string): Promise<Context> {
  const [services, professionals] = await Promise.all([store.listServices(), store.listProfessionals()]);
  const service = services.find((s) => s.id === serviceId);
  const professional = professionals.find((p) => p.id === professionalId);
  if (!service) throw new NotFoundError("Service");
  if (!professional || !professional.serviceIds.includes(service.id)) throw new NotFoundError("Professional for this service");
  return { service, professional };
}

/** First and last bookable local dates for the given instant. */
export function bookableRange(cfg: BusinessConfig, now: Date): { first: string; last: string } {
  const first = localDateOf(now, cfg.timeZone);
  return { first, last: addDays(first, cfg.horizonDays - 1) };
}

/** Free start times (UTC instants) for one professional, service and local date. */
export async function availableSlots(
  store: Store,
  cfg: BusinessConfig,
  q: { professionalId: string; serviceId: string; date: string; ignoreBookingId?: string; durationMin?: number },
  now: Date,
): Promise<Date[]> {
  const days = await bookableDays(store, cfg, q, now);
  return days.find((d) => d.date === q.date)?.slots ?? [];
}

/** Every bookable day in the horizon with its free slots. Loads schedule and bookings once.
 *  `ignoreBookingId` leaves one booking out and `durationMin` overrides the service length, both for moving a booking. */
export async function bookableDays(
  store: Store,
  cfg: BusinessConfig,
  q: { professionalId: string; serviceId: string; ignoreBookingId?: string; durationMin?: number },
  now: Date,
): Promise<{ date: string; slots: Date[] }[]> {
  const { service } = await loadContext(store, q.professionalId, q.serviceId);
  const { first, last } = bookableRange(cfg, now);
  const schedule = await store.getSchedule(q.professionalId);
  // Start a buffer earlier so a booking from the evening before still blocks early slots.
  const from = new Date(localToUtc(first, 0, cfg.timeZone).getTime() - cfg.bufferMin * MINUTE);
  const to = localToUtc(addDays(last, 1), 0, cfg.timeZone);
  // When moving a booking, its current time must not block its own new time.
  const bookings = (await store.listBookings(q.professionalId, from, to)).filter((b) => b.id !== q.ignoreBookingId);

  const out: { date: string; slots: Date[] }[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    out.push({
      date,
      slots: computeSlots({
        date,
        timeZone: cfg.timeZone,
        weeklyHours: schedule.weeklyHours,
        daysOff: schedule.daysOff,
        bookings,
        durationMin: q.durationMin ?? service.durationMin,
        bufferMin: cfg.bufferMin,
        stepMin: cfg.stepMin,
        now,
        minNoticeMin: cfg.minNoticeMin,
      }),
    });
  }
  return out;
}

/**
 * Books a slot after checking it is still one of the free slots. The database
 * constraint is the final guard if two clients pick the same slot at once.
 */
export async function bookSlot(
  store: Store,
  cfg: BusinessConfig,
  input: { professionalId: string; serviceId: string; start: Date; clientName: string; clientEmail: string },
  now: Date,
): Promise<BookingRecord> {
  const date = localDateOf(input.start, cfg.timeZone);
  const slots = await availableSlots(store, cfg, { professionalId: input.professionalId, serviceId: input.serviceId, date }, now);
  if (!slots.some((s) => s.getTime() === input.start.getTime())) throw new SlotTakenError();
  return store.createBooking(input);
}
