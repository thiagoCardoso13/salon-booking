import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  date,
  check,
} from "drizzle-orm/pg-core";

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    durationMin: integer("duration_min").notNull(),
    priceCents: integer("price_cents").notNull().default(0),
  },
  (t) => [check("services_duration_positive", sql`${t.durationMin} > 0`)],
);

export const professionals = pgTable("professionals", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
});

export const professionalServices = pgTable(
  "professional_services",
  {
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.professionalId, t.serviceId] })],
);

export const weeklyHours = pgTable(
  "weekly_hours",
  {
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id, { onDelete: "cascade" }),
    weekday: smallint("weekday").notNull(), // 0 = Sunday ... 6 = Saturday
    startMin: smallint("start_min").notNull(),
    endMin: smallint("end_min").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.professionalId, t.weekday, t.startMin] }),
    check("weekly_hours_weekday", sql`${t.weekday} between 0 and 6`),
    check("weekly_hours_range", sql`${t.startMin} >= 0 and ${t.endMin} <= 1440 and ${t.startMin} < ${t.endMin}`),
  ],
);

export const daysOff = pgTable(
  "days_off",
  {
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.professionalId, t.day] })],
);

/**
 * The "no double booking" rule lives in the database: migration 0001 adds
 *   EXCLUDE USING gist (professional_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
 *   WHERE (status = 'confirmed')
 * Drizzle cannot describe exclusion constraints, so it is written by hand there.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email").notNull(),
    status: text("status", { enum: ["confirmed", "cancelled"] }).notNull().default("confirmed"),
    /** Set when the day-before reminder was sent (or is being sent). Cleared when the booking moves. */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true, mode: "date" }),
    cancelToken: uuid("cancel_token").notNull().defaultRandom().unique(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    check("bookings_range", sql`${t.startsAt} < ${t.endsAt}`),
    index("bookings_professional_start").on(t.professionalId, t.startsAt),
  ],
);
