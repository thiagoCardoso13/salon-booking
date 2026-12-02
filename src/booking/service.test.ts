import { beforeEach, describe, expect, it } from "vitest";
import { hm } from "@/core/availability";
import { MemoryStore } from "@/store/memory";
import { NotFoundError, SlotTakenError } from "@/store/types";
import type { BusinessConfig } from "./config";
import { availableSlots, bookSlot, bookableDays, bookableRange } from "./service";

const cfg: BusinessConfig = { name: "Test", timeZone: "Europe/Madrid", bufferMin: 0, stepMin: 60, minNoticeMin: 0, horizonDays: 7 };
// Monday 2026-12-07 07:00 UTC = 08:00 in Madrid.
const NOW = new Date("2026-12-07T07:00:00Z");
const MONDAY = "2026-12-07";
const times = (slots: Date[]) => slots.map((s) => s.toISOString().slice(11, 16));

async function setup(over: Partial<BusinessConfig> = {}) {
  const store = new MemoryStore();
  const service = await store.createService({ name: "Cut", durationMin: 60 });
  const other = await store.createService({ name: "Color", durationMin: 120 });
  const ana = await store.createProfessional({ name: "Ana", serviceIds: [service.id] });
  await store.setWeeklyHours(ana.id, {
    1: [{ start: hm("09:00"), end: hm("12:00") }],
    2: [{ start: hm("09:00"), end: hm("11:00") }],
  });
  return { store, service, other, ana, config: { ...cfg, ...over } };
}

describe("availableSlots", () => {
  it("returns the working hours as UTC instants", async () => {
    const { store, service, ana, config } = await setup();
    const slots = await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: MONDAY }, NOW);
    expect(times(slots)).toEqual(["08:00", "09:00", "10:00"]); // 09:00-12:00 Madrid
  });

  it("removes booked times and respects the buffer", async () => {
    const { store, service, ana, config } = await setup({ bufferMin: 30, stepMin: 30 });
    await store.createBooking({ professionalId: ana.id, serviceId: service.id, start: new Date("2026-12-07T08:00:00Z"), clientName: "A", clientEmail: "a@example.com" });
    const slots = await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: MONDAY }, NOW);
    // Booked 08:00-09:00 plus 30 min buffer: next free start is 09:30, and 09:30 + 60 fits before 11:00.
    expect(times(slots)).toEqual(["09:30", "10:00"]);
  });

  it("hides slots inside the minimum notice and past days", async () => {
    const { store, service, ana, config } = await setup({ minNoticeMin: 120 });
    const slots = await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: MONDAY }, NOW);
    expect(times(slots)).toEqual(["09:00", "10:00"]); // now + 2h = 09:00 UTC
    expect(await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: "2026-12-06" }, NOW)).toEqual([]);
  });

  it("returns nothing beyond the booking horizon", async () => {
    const { store, service, ana, config } = await setup();
    expect(await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: "2026-12-14" }, NOW)).toEqual([]);
  });

  it("rejects a service the professional does not offer", async () => {
    const { store, other, ana, config } = await setup();
    await expect(availableSlots(store, config, { professionalId: ana.id, serviceId: other.id, date: MONDAY }, NOW)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("bookableDays", () => {
  it("covers the horizon starting today, with empty days included", async () => {
    const { store, service, ana, config } = await setup();
    const days = await bookableDays(store, config, { professionalId: ana.id, serviceId: service.id }, NOW);
    expect(days.map((d) => d.date)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(days.map((d) => d.slots.length)).toEqual([3, 2, 0, 0, 0, 0, 0]);
  });

  it("shows tomorrow's date when it is already tomorrow in Madrid", () => {
    const range = bookableRange(cfg, new Date("2026-12-07T23:30:00Z"));
    expect(range.first).toBe("2026-12-08");
    expect(range.last).toBe("2026-12-14");
  });
});

describe("bookSlot", () => {
  const client = { clientName: "Maria", clientEmail: "maria@example.com" };
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    ctx = await setup();
  });

  it("books a free slot and removes it from availability", async () => {
    const { store, service, ana, config } = ctx;
    const start = new Date("2026-12-07T09:00:00Z");
    const b = await bookSlot(store, config, { professionalId: ana.id, serviceId: service.id, start, ...client }, NOW);
    expect(b.end).toEqual(new Date("2026-12-07T10:00:00Z"));
    const slots = await availableSlots(store, config, { professionalId: ana.id, serviceId: service.id, date: MONDAY }, NOW);
    expect(times(slots)).toEqual(["08:00", "10:00"]);
  });

  it("refuses times outside working hours, off the step grid, or in the past", async () => {
    const { store, service, ana, config } = ctx;
    for (const iso of ["2026-12-07T05:00:00Z", "2026-12-07T09:15:00Z", "2026-12-06T09:00:00Z"]) {
      await expect(
        bookSlot(store, config, { professionalId: ana.id, serviceId: service.id, start: new Date(iso), ...client }, NOW),
      ).rejects.toBeInstanceOf(SlotTakenError);
    }
  });

  it("refuses a second booking for the same slot", async () => {
    const { store, service, ana, config } = ctx;
    const input = { professionalId: ana.id, serviceId: service.id, start: new Date("2026-12-07T09:00:00Z"), ...client };
    await bookSlot(store, config, input, NOW);
    await expect(bookSlot(store, config, input, NOW)).rejects.toBeInstanceOf(SlotTakenError);
  });
});

describe("ignoreBookingId (moving a booking)", () => {
  it("lets a booking's own time and the time next to it be free", async () => {
    const ctx = await setup();
    const { store, service, ana, config } = ctx;
    const b = await store.createBooking({ professionalId: ana.id, serviceId: service.id, start: new Date("2026-12-07T09:00:00Z"), clientName: "A", clientEmail: "a@example.com" });
    const q = { professionalId: ana.id, serviceId: service.id, date: MONDAY };
    expect(times(await availableSlots(store, config, q, NOW))).toEqual(["08:00", "10:00"]);
    expect(times(await availableSlots(store, config, { ...q, ignoreBookingId: b.id }, NOW))).toEqual(["08:00", "09:00", "10:00"]);
  });
});
