import { randomUUID } from "node:crypto";
import { normalizeIntervals, type WeeklyHours } from "@/core/availability";
import { parseIsoDate } from "@/core/time";
import {
  NotFoundError,
  SlotTakenError,
  type BookingRecord,
  type NewBooking,
  type Professional,
  type Schedule,
  type Service,
  type Store,
} from "./types";

const MINUTE = 60_000;

/** In-memory Store for tests and local experiments. Same behavior as the database one. */
export class MemoryStore implements Store {
  private services = new Map<string, Service>();
  private professionals = new Map<string, Professional>();
  private schedules = new Map<string, Schedule>();
  private bookings = new Map<string, BookingRecord>();

  async createService(input: { name: string; durationMin: number; priceCents?: number }) {
    if (!(input.durationMin > 0)) throw new RangeError("durationMin must be positive");
    const s: Service = { id: randomUUID(), name: input.name, durationMin: input.durationMin, priceCents: input.priceCents ?? 0 };
    this.services.set(s.id, s);
    return { ...s };
  }

  async updateService(id: string, input: { name: string; durationMin: number; priceCents: number }) {
    const s = this.services.get(id);
    if (!s) throw new NotFoundError("Service");
    if (!(input.durationMin > 0)) throw new RangeError("durationMin must be positive");
    Object.assign(s, input);
    return { ...s };
  }

  async listServices() {
    return [...this.services.values()].map((s) => ({ ...s }));
  }

  async createProfessional(input: { name: string; serviceIds: string[] }) {
    for (const id of input.serviceIds) {
      if (!this.services.has(id)) throw new NotFoundError("Service");
    }
    const p: Professional = { id: randomUUID(), name: input.name, serviceIds: [...new Set(input.serviceIds)] };
    this.professionals.set(p.id, p);
    this.schedules.set(p.id, { weeklyHours: {}, daysOff: [] });
    return { ...p, serviceIds: [...p.serviceIds] };
  }

  async updateProfessional(id: string, input: { name: string; serviceIds: string[] }) {
    const p = this.professionals.get(id);
    if (!p) throw new NotFoundError("Professional");
    for (const sid of input.serviceIds) {
      if (!this.services.has(sid)) throw new NotFoundError("Service");
    }
    p.name = input.name;
    p.serviceIds = [...new Set(input.serviceIds)];
    return { ...p, serviceIds: [...p.serviceIds] };
  }

  async listProfessionals() {
    return [...this.professionals.values()].map((p) => ({ ...p, serviceIds: [...p.serviceIds] }));
  }

  async setWeeklyHours(professionalId: string, hours: WeeklyHours) {
    const schedule = this.requireSchedule(professionalId);
    const clean: WeeklyHours = {};
    for (const [day, intervals] of Object.entries(hours)) {
      const weekday = Number(day);
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new RangeError(`Invalid weekday ${day}`);
      if (intervals && intervals.length > 0) clean[weekday] = normalizeIntervals(intervals);
    }
    schedule.weeklyHours = clean;
  }

  async setDaysOff(professionalId: string, days: string[]) {
    const schedule = this.requireSchedule(professionalId);
    days.forEach(parseIsoDate);
    schedule.daysOff = [...new Set(days)].sort();
  }

  async getSchedule(professionalId: string) {
    const s = this.requireSchedule(professionalId);
    return structuredClone(s);
  }

  async createBooking(input: NewBooking) {
    const service = this.services.get(input.serviceId);
    const professional = this.professionals.get(input.professionalId);
    if (!service) throw new NotFoundError("Service");
    if (!professional) throw new NotFoundError("Professional");
    if (!professional.serviceIds.includes(service.id)) throw new NotFoundError("Service for this professional");

    const start = input.start;
    const end = new Date(start.getTime() + service.durationMin * MINUTE);
    for (const b of this.bookings.values()) {
      if (b.professionalId === input.professionalId && b.status === "confirmed" && start < b.end && b.start < end) {
        throw new SlotTakenError();
      }
    }
    const record: BookingRecord = {
      id: randomUUID(),
      professionalId: input.professionalId,
      serviceId: input.serviceId,
      start,
      end,
      clientName: input.clientName,
      clientEmail: input.clientEmail,
      status: "confirmed",
      cancelToken: randomUUID(),
      reminderSentAt: null,
      createdAt: new Date(),
    };
    this.bookings.set(record.id, record);
    return { ...record };
  }

  async getBooking(id: string) {
    const b = this.bookings.get(id);
    return b ? { ...b } : null;
  }

  async listAllBookings(from: Date, to: Date) {
    return [...this.bookings.values()]
      .filter((b) => b.status === "confirmed" && b.start < to && from < b.end)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((b) => ({ ...b }));
  }

  async moveBooking(id: string, start: Date) {
    const b = this.bookings.get(id);
    if (!b || b.status !== "confirmed") throw new NotFoundError("Booking");
    const end = new Date(start.getTime() + (b.end.getTime() - b.start.getTime()));
    for (const other of this.bookings.values()) {
      if (other.id !== id && other.professionalId === b.professionalId && other.status === "confirmed" && start < other.end && other.start < end) {
        throw new SlotTakenError();
      }
    }
    b.start = start;
    b.end = end;
    b.reminderSentAt = null;
    return { ...b };
  }

  async listBookings(professionalId: string, from: Date, to: Date) {
    return [...this.bookings.values()]
      .filter((b) => b.professionalId === professionalId && b.status === "confirmed" && b.start < to && from < b.end)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((b) => ({ ...b }));
  }

  async claimReminder(id: string, at: Date) {
    const b = this.bookings.get(id);
    if (!b || b.status !== "confirmed" || b.reminderSentAt) return false;
    b.reminderSentAt = at;
    return true;
  }

  async releaseReminder(id: string) {
    const b = this.bookings.get(id);
    if (b) b.reminderSentAt = null;
  }

  async getBookingByToken(token: string) {
    for (const b of this.bookings.values()) if (b.cancelToken === token) return { ...b };
    return null;
  }

  async cancelBooking(token: string) {
    for (const b of this.bookings.values()) {
      if (b.cancelToken === token) {
        b.status = "cancelled";
        return { ...b };
      }
    }
    return null;
  }

  private requireSchedule(professionalId: string) {
    const s = this.schedules.get(professionalId);
    if (!s) throw new NotFoundError("Professional");
    return s;
  }
}
