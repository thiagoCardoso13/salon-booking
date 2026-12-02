import type { WeeklyHours } from "@/core/availability";

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  priceCents: number;
}

export interface Professional {
  id: string;
  name: string;
  serviceIds: string[];
}

export interface Schedule {
  weeklyHours: WeeklyHours;
  daysOff: string[]; // YYYY-MM-DD, sorted
}

export type BookingStatus = "confirmed" | "cancelled";

export interface BookingRecord {
  id: string;
  professionalId: string;
  serviceId: string;
  start: Date;
  end: Date;
  clientName: string;
  clientEmail: string;
  status: BookingStatus;
  cancelToken: string;
  /** Null until the reminder email is sent. */
  reminderSentAt: Date | null;
  createdAt: Date;
}

export interface NewBooking {
  professionalId: string;
  serviceId: string;
  start: Date;
  clientName: string;
  clientEmail: string;
}

/** Another confirmed booking already uses part of that time. */
export class SlotTakenError extends Error {
  constructor() {
    super("That time is no longer available");
    this.name = "SlotTakenError";
  }
}

/** A referenced professional or service does not exist, or the professional does not offer the service. */
export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}

export interface Store {
  createService(input: { name: string; durationMin: number; priceCents?: number }): Promise<Service>;
  listServices(): Promise<Service[]>;

  /** Changing a service does not change bookings that already exist. */
  updateService(id: string, input: { name: string; durationMin: number; priceCents: number }): Promise<Service>;

  createProfessional(input: { name: string; serviceIds: string[] }): Promise<Professional>;
  updateProfessional(id: string, input: { name: string; serviceIds: string[] }): Promise<Professional>;
  listProfessionals(): Promise<Professional[]>;

  /** Replaces the whole weekly schedule of a professional. */
  setWeeklyHours(professionalId: string, hours: WeeklyHours): Promise<void>;
  /** Replaces all days off of a professional. */
  setDaysOff(professionalId: string, days: string[]): Promise<void>;
  getSchedule(professionalId: string): Promise<Schedule>;

  /** The end time comes from the service duration. Throws SlotTakenError on overlap. */
  createBooking(input: NewBooking): Promise<BookingRecord>;
  getBooking(id: string): Promise<BookingRecord | null>;
  /** Confirmed bookings of all professionals overlapping [from, to), ordered by start. */
  listAllBookings(from: Date, to: Date): Promise<BookingRecord[]>;
  /** Moves a confirmed booking, keeping its length and clearing its reminder mark. Throws NotFoundError or SlotTakenError. */
  moveBooking(id: string, start: Date): Promise<BookingRecord>;
  /** Confirmed bookings overlapping [from, to), ordered by start. */
  listBookings(professionalId: string, from: Date, to: Date): Promise<BookingRecord[]>;
  /**
   * Marks the reminder as sent, but only if it was not marked yet and the booking
   * is confirmed. Returns true for exactly one caller, so two overlapping cron
   * runs cannot both send it.
   */
  claimReminder(id: string, at: Date): Promise<boolean>;
  /** Undoes claimReminder after a failed send so the next run retries. */
  releaseReminder(id: string): Promise<void>;
  getBookingByToken(token: string): Promise<BookingRecord | null>;
  /** Idempotent. Returns null when the token is unknown. */
  cancelBooking(token: string): Promise<BookingRecord | null>;
}
