import { and, asc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { normalizeIntervals, type WeeklyHours } from "@/core/availability";
import { parseIsoDate } from "@/core/time";
import * as schema from "./schema";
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

/** Any Drizzle Postgres database: PGlite in tests, a Neon or node-postgres driver in production. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MINUTE = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXCLUSION_VIOLATION = "23P01";

/** Drizzle wraps driver errors, so look through the cause chain for the Postgres code. */
function pgCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let i = 0; i < 5 && current; i++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

function toRecord(row: typeof schema.bookings.$inferSelect): BookingRecord {
  return {
    id: row.id,
    professionalId: row.professionalId,
    serviceId: row.serviceId,
    start: row.startsAt,
    end: row.endsAt,
    clientName: row.clientName,
    clientEmail: row.clientEmail,
    status: row.status,
    cancelToken: row.cancelToken,
    reminderSentAt: row.reminderSentAt,
    createdAt: row.createdAt,
  };
}

export class DrizzleStore implements Store {
  constructor(private readonly db: Db) {}

  async createService(input: { name: string; durationMin: number; priceCents?: number }): Promise<Service> {
    if (!(input.durationMin > 0)) throw new RangeError("durationMin must be positive");
    const [row] = await this.db
      .insert(schema.services)
      .values({ name: input.name, durationMin: input.durationMin, priceCents: input.priceCents ?? 0 })
      .returning();
    return row;
  }

  async updateService(id: string, input: { name: string; durationMin: number; priceCents: number }): Promise<Service> {
    if (!(input.durationMin > 0)) throw new RangeError("durationMin must be positive");
    if (!UUID.test(id)) throw new NotFoundError("Service");
    const [row] = await this.db.update(schema.services).set(input).where(eq(schema.services.id, id)).returning();
    if (!row) throw new NotFoundError("Service");
    return row;
  }

  async listServices(): Promise<Service[]> {
    return this.db.select().from(schema.services).orderBy(asc(schema.services.name));
  }

  async createProfessional(input: { name: string; serviceIds: string[] }): Promise<Professional> {
    const serviceIds = [...new Set(input.serviceIds)];
    if (serviceIds.some((id) => !UUID.test(id))) throw new NotFoundError("Service");
    if (serviceIds.length > 0) {
      const found = await this.db.select({ id: schema.services.id }).from(schema.services).where(inArray(schema.services.id, serviceIds));
      if (found.length !== serviceIds.length) throw new NotFoundError("Service");
    }
    return this.db.transaction(async (tx) => {
      const [p] = await tx.insert(schema.professionals).values({ name: input.name }).returning();
      if (serviceIds.length > 0) {
        await tx.insert(schema.professionalServices).values(serviceIds.map((serviceId) => ({ professionalId: p.id, serviceId })));
      }
      return { id: p.id, name: p.name, serviceIds };
    });
  }

  async updateProfessional(id: string, input: { name: string; serviceIds: string[] }): Promise<Professional> {
    await this.requireProfessional(id);
    const serviceIds = [...new Set(input.serviceIds)];
    if (serviceIds.some((sid) => !UUID.test(sid))) throw new NotFoundError("Service");
    if (serviceIds.length > 0) {
      const found = await this.db.select({ id: schema.services.id }).from(schema.services).where(inArray(schema.services.id, serviceIds));
      if (found.length !== serviceIds.length) throw new NotFoundError("Service");
    }
    await this.db.transaction(async (tx) => {
      await tx.update(schema.professionals).set({ name: input.name }).where(eq(schema.professionals.id, id));
      await tx.delete(schema.professionalServices).where(eq(schema.professionalServices.professionalId, id));
      if (serviceIds.length > 0) {
        await tx.insert(schema.professionalServices).values(serviceIds.map((serviceId) => ({ professionalId: id, serviceId })));
      }
    });
    return { id, name: input.name, serviceIds };
  }

  async listProfessionals(): Promise<Professional[]> {
    const people = await this.db.select().from(schema.professionals).orderBy(asc(schema.professionals.name));
    const links = await this.db.select().from(schema.professionalServices);
    return people.map((p) => ({
      id: p.id,
      name: p.name,
      serviceIds: links.filter((l) => l.professionalId === p.id).map((l) => l.serviceId),
    }));
  }

  async setWeeklyHours(professionalId: string, hours: WeeklyHours): Promise<void> {
    await this.requireProfessional(professionalId);
    const rows: (typeof schema.weeklyHours.$inferInsert)[] = [];
    for (const [day, intervals] of Object.entries(hours)) {
      const weekday = Number(day);
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new RangeError(`Invalid weekday ${day}`);
      for (const i of normalizeIntervals(intervals ?? [])) {
        rows.push({ professionalId, weekday, startMin: i.start, endMin: i.end });
      }
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(schema.weeklyHours).where(eq(schema.weeklyHours.professionalId, professionalId));
      if (rows.length > 0) await tx.insert(schema.weeklyHours).values(rows);
    });
  }

  async setDaysOff(professionalId: string, days: string[]): Promise<void> {
    await this.requireProfessional(professionalId);
    days.forEach(parseIsoDate);
    const unique = [...new Set(days)];
    await this.db.transaction(async (tx) => {
      await tx.delete(schema.daysOff).where(eq(schema.daysOff.professionalId, professionalId));
      if (unique.length > 0) await tx.insert(schema.daysOff).values(unique.map((day) => ({ professionalId, day })));
    });
  }

  async getSchedule(professionalId: string): Promise<Schedule> {
    await this.requireProfessional(professionalId);
    const hours = await this.db
      .select()
      .from(schema.weeklyHours)
      .where(eq(schema.weeklyHours.professionalId, professionalId))
      .orderBy(asc(schema.weeklyHours.weekday), asc(schema.weeklyHours.startMin));
    const off = await this.db
      .select()
      .from(schema.daysOff)
      .where(eq(schema.daysOff.professionalId, professionalId))
      .orderBy(asc(schema.daysOff.day));
    const weeklyHours: WeeklyHours = {};
    for (const h of hours) (weeklyHours[h.weekday] ??= []).push({ start: h.startMin, end: h.endMin });
    return { weeklyHours, daysOff: off.map((d) => d.day) };
  }

  async createBooking(input: NewBooking): Promise<BookingRecord> {
    if (!UUID.test(input.professionalId) || !UUID.test(input.serviceId)) throw new NotFoundError("Professional or service");
    const [offered] = await this.db
      .select({ durationMin: schema.services.durationMin })
      .from(schema.professionalServices)
      .innerJoin(schema.services, eq(schema.services.id, schema.professionalServices.serviceId))
      .where(
        and(
          eq(schema.professionalServices.professionalId, input.professionalId),
          eq(schema.professionalServices.serviceId, input.serviceId),
        ),
      );
    if (!offered) throw new NotFoundError("Service for this professional");

    try {
      const [row] = await this.db
        .insert(schema.bookings)
        .values({
          professionalId: input.professionalId,
          serviceId: input.serviceId,
          startsAt: input.start,
          endsAt: new Date(input.start.getTime() + offered.durationMin * MINUTE),
          clientName: input.clientName,
          clientEmail: input.clientEmail,
        })
        .returning();
      return toRecord(row);
    } catch (err) {
      if (pgCode(err) === EXCLUSION_VIOLATION) throw new SlotTakenError();
      throw err;
    }
  }

  async getBooking(id: string): Promise<BookingRecord | null> {
    if (!UUID.test(id)) return null;
    const [row] = await this.db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
    return row ? toRecord(row) : null;
  }

  async listAllBookings(from: Date, to: Date): Promise<BookingRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.bookings)
      .where(and(eq(schema.bookings.status, "confirmed"), lt(schema.bookings.startsAt, to), gt(schema.bookings.endsAt, from)))
      .orderBy(asc(schema.bookings.startsAt));
    return rows.map(toRecord);
  }

  async moveBooking(id: string, start: Date): Promise<BookingRecord> {
    if (!UUID.test(id)) throw new NotFoundError("Booking");
    const [current] = await this.db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.status, "confirmed")));
    if (!current) throw new NotFoundError("Booking");
    const end = new Date(start.getTime() + (current.endsAt.getTime() - current.startsAt.getTime()));
    try {
      const [row] = await this.db.update(schema.bookings).set({ startsAt: start, endsAt: end, reminderSentAt: null }).where(eq(schema.bookings.id, id)).returning();
      return toRecord(row);
    } catch (err) {
      if (pgCode(err) === EXCLUSION_VIOLATION) throw new SlotTakenError();
      throw err;
    }
  }

  async listBookings(professionalId: string, from: Date, to: Date): Promise<BookingRecord[]> {
    if (!UUID.test(professionalId)) return [];
    const rows = await this.db
      .select()
      .from(schema.bookings)
      .where(
        and(
          eq(schema.bookings.professionalId, professionalId),
          eq(schema.bookings.status, "confirmed"),
          lt(schema.bookings.startsAt, to),
          gt(schema.bookings.endsAt, from),
        ),
      )
      .orderBy(asc(schema.bookings.startsAt));
    return rows.map(toRecord);
  }

  async claimReminder(id: string, at: Date): Promise<boolean> {
    if (!UUID.test(id)) return false;
    // One atomic UPDATE: only the caller that flips NULL to a time gets a row back.
    const rows = await this.db
      .update(schema.bookings)
      .set({ reminderSentAt: at })
      .where(and(eq(schema.bookings.id, id), eq(schema.bookings.status, "confirmed"), isNull(schema.bookings.reminderSentAt)))
      .returning({ id: schema.bookings.id });
    return rows.length === 1;
  }

  async releaseReminder(id: string): Promise<void> {
    if (!UUID.test(id)) return;
    await this.db.update(schema.bookings).set({ reminderSentAt: null }).where(eq(schema.bookings.id, id));
  }

  async getBookingByToken(token: string): Promise<BookingRecord | null> {
    if (!UUID.test(token)) return null;
    const [row] = await this.db.select().from(schema.bookings).where(eq(schema.bookings.cancelToken, token));
    return row ? toRecord(row) : null;
  }

  async cancelBooking(token: string): Promise<BookingRecord | null> {
    if (!UUID.test(token)) return null;
    const [row] = await this.db
      .update(schema.bookings)
      .set({ status: "cancelled" })
      .where(eq(schema.bookings.cancelToken, token))
      .returning();
    return row ? toRecord(row) : null;
  }

  private async requireProfessional(id: string) {
    if (!UUID.test(id)) throw new NotFoundError("Professional");
    const [p] = await this.db.select({ id: schema.professionals.id }).from(schema.professionals).where(eq(schema.professionals.id, id));
    if (!p) throw new NotFoundError("Professional");
  }
}
