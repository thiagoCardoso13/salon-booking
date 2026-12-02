import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { hm } from "@/core/availability";
import { MemoryStore } from "./memory";
import { createRealPgTestStore, createTestStore } from "./test-db";
import { NotFoundError, SlotTakenError, type Store } from "./types";

const closers: (() => Promise<unknown>)[] = [];
afterAll(async () => {
  await Promise.all(closers.map((c) => c()));
});

const implementations: [string, () => Promise<Store>][] = [
  ["MemoryStore", async () => new MemoryStore()],
  [
    "DrizzleStore (PGlite)",
    async () => {
      const t = await createTestStore();
      closers.push(t.close);
      return t.store;
    },
  ],
  // Runs only when a real Postgres is provided, as in CI: TEST_DATABASE_URL=postgres://...
  ...(process.env.TEST_DATABASE_URL
    ? [
        [
          "DrizzleStore (real Postgres)",
          async () => {
            const t = await createRealPgTestStore(process.env.TEST_DATABASE_URL!);
            closers.push(t.close);
            return t.store;
          },
        ] as [string, () => Promise<Store>],
      ]
    : []),
];

const at = (hhmm: string, day = "2026-12-07") => new Date(`${day}T${hhmm}:00Z`);

async function setup(make: () => Promise<Store>) {
  const store = await make();
  const cut = await store.createService({ name: "Haircut", durationMin: 60, priceCents: 2500 });
  const color = await store.createService({ name: "Color", durationMin: 120 });
  const ana = await store.createProfessional({ name: "Ana", serviceIds: [cut.id, color.id] });
  const leo = await store.createProfessional({ name: "Leo", serviceIds: [cut.id] });
  const client = { clientName: "Maria", clientEmail: "maria@example.com" };
  return { store, cut, color, ana, leo, client };
}

describe.each(implementations)("Store contract: %s", (_name, make) => {
  it("creates and lists services and professionals", async () => {
    const { store, cut, color, ana } = await setup(make);
    expect((await store.listServices()).map((s) => s.name).sort()).toEqual(["Color", "Haircut"]);
    expect(cut.priceCents).toBe(2500);
    expect(color.priceCents).toBe(0);
    const people = await store.listProfessionals();
    expect(people.map((p) => p.name).sort()).toEqual(["Ana", "Leo"]);
    expect(people.find((p) => p.id === ana.id)?.serviceIds.sort()).toEqual([cut.id, color.id].sort());
  });

  it("rejects a professional with an unknown service", async () => {
    const store = await make();
    await expect(store.createProfessional({ name: "X", serviceIds: [randomUUID()] })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("stores and replaces weekly hours and days off", async () => {
    const { store, ana } = await setup(make);
    await store.setWeeklyHours(ana.id, {
      1: [{ start: hm("15:00"), end: hm("18:00") }, { start: hm("09:00"), end: hm("13:00") }],
      2: [],
    });
    await store.setDaysOff(ana.id, ["2026-12-25", "2026-12-24", "2026-12-25"]);
    expect(await store.getSchedule(ana.id)).toEqual({
      weeklyHours: { 1: [{ start: 540, end: 780 }, { start: 900, end: 1080 }] },
      daysOff: ["2026-12-24", "2026-12-25"],
    });
    await store.setWeeklyHours(ana.id, { 3: [{ start: 600, end: 700 }] });
    await store.setDaysOff(ana.id, []);
    expect(await store.getSchedule(ana.id)).toEqual({ weeklyHours: { 3: [{ start: 600, end: 700 }] }, daysOff: [] });
  });

  it("rejects schedule changes for unknown professionals and invalid input", async () => {
    const { store, ana } = await setup(make);
    await expect(store.setWeeklyHours(randomUUID(), {})).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.getSchedule(randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.setWeeklyHours(ana.id, { 9: [{ start: 0, end: 60 }] })).rejects.toThrow(RangeError);
    await expect(store.setDaysOff(ana.id, ["2026-02-30"])).rejects.toThrow(RangeError);
  });

  it("creates a booking whose end comes from the service duration", async () => {
    const { store, color, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: color.id, start: at("09:00"), ...client });
    expect(b.end).toEqual(at("11:00"));
    expect(b.status).toBe("confirmed");
    expect(b.cancelToken).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rejects overlapping bookings for the same professional", async () => {
    const { store, cut, ana, client } = await setup(make);
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    for (const start of ["08:30", "09:00", "09:30"]) {
      await expect(
        store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at(start), ...client }),
      ).rejects.toBeInstanceOf(SlotTakenError);
    }
  });

  it("allows back-to-back bookings and the same time for another professional", async () => {
    const { store, cut, ana, leo, client } = await setup(make);
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("10:00"), ...client });
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("08:00"), ...client });
    await store.createBooking({ professionalId: leo.id, serviceId: cut.id, start: at("09:00"), ...client });
  });

  it("rejects a service the professional does not offer, and unknown ids", async () => {
    const { store, color, leo, client } = await setup(make);
    await expect(store.createBooking({ professionalId: leo.id, serviceId: color.id, start: at("09:00"), ...client })).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.createBooking({ professionalId: randomUUID(), serviceId: color.id, start: at("09:00"), ...client })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lists only confirmed bookings overlapping the range, ordered by start", async () => {
    const { store, cut, ana, leo, client } = await setup(make);
    const late = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("14:00"), ...client });
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    await store.createBooking({ professionalId: leo.id, serviceId: cut.id, start: at("09:00"), ...client });
    await store.cancelBooking(late.cancelToken);
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("11:00"), ...client });

    const list = await store.listBookings(ana.id, at("00:00"), at("23:59"));
    expect(list.map((b) => b.start)).toEqual([at("09:00"), at("11:00")]);
    // A range that only touches the end of a booking does not include it.
    expect(await store.listBookings(ana.id, at("10:00"), at("11:00"))).toEqual([]);
    expect((await store.listBookings(ana.id, at("09:59"), at("10:01"))).length).toBe(1);
  });

  it("cancels by token, frees the time, and is idempotent", async () => {
    const { store, cut, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    expect((await store.getBookingByToken(b.cancelToken))?.status).toBe("confirmed");
    expect((await store.cancelBooking(b.cancelToken))?.status).toBe("cancelled");
    expect((await store.cancelBooking(b.cancelToken))?.status).toBe("cancelled");
    expect((await store.getBookingByToken(b.cancelToken))?.status).toBe("cancelled");
    await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
  });

  it("returns null for unknown or malformed tokens", async () => {
    const store = await make();
    expect(await store.getBookingByToken(randomUUID())).toBeNull();
    expect(await store.getBookingByToken("nope")).toBeNull();
    expect(await store.cancelBooking(randomUUID())).toBeNull();
    expect(await store.cancelBooking("nope")).toBeNull();
  });

  it("updates a service without changing existing bookings", async () => {
    const { store, cut, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    const updated = await store.updateService(cut.id, { name: "Cut & style", durationMin: 90, priceCents: 3000 });
    expect(updated).toMatchObject({ id: cut.id, name: "Cut & style", durationMin: 90, priceCents: 3000 });
    expect((await store.getBooking(b.id))?.end).toEqual(at("10:00"));
    const next = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("12:00"), ...client });
    expect(next.end).toEqual(at("13:30"));
    await expect(store.updateService(randomUUID(), { name: "x", durationMin: 10, priceCents: 0 })).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.updateService(cut.id, { name: "x", durationMin: 0, priceCents: 0 })).rejects.toThrow(RangeError);
  });

  it("updates a professional's name and services", async () => {
    const { store, cut, color, leo } = await setup(make);
    const updated = await store.updateProfessional(leo.id, { name: "Leo B.", serviceIds: [color.id] });
    expect(updated).toMatchObject({ id: leo.id, name: "Leo B.", serviceIds: [color.id] });
    const listed = (await store.listProfessionals()).find((p) => p.id === leo.id);
    expect(listed).toMatchObject({ name: "Leo B.", serviceIds: [color.id] });
    await expect(store.updateProfessional(randomUUID(), { name: "x", serviceIds: [] })).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.updateProfessional(leo.id, { name: "x", serviceIds: [randomUUID()] })).rejects.toBeInstanceOf(NotFoundError);
    void cut;
  });

  it("gets a booking by id and lists confirmed bookings of everyone", async () => {
    const { store, cut, ana, leo, client } = await setup(make);
    const a = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("11:00"), ...client });
    await store.createBooking({ professionalId: leo.id, serviceId: cut.id, start: at("09:00"), ...client });
    const gone = await store.createBooking({ professionalId: leo.id, serviceId: cut.id, start: at("15:00"), ...client });
    await store.cancelBooking(gone.cancelToken);
    expect((await store.getBooking(a.id))?.id).toBe(a.id);
    expect(await store.getBooking(randomUUID())).toBeNull();
    expect(await store.getBooking("nope")).toBeNull();
    const all = await store.listAllBookings(at("00:00"), at("23:59"));
    expect(all.map((b) => b.start)).toEqual([at("09:00"), at("11:00")]);
  });

  it("moves a booking, keeping its length and never onto another booking", async () => {
    const { store, color, ana, client } = await setup(make);
    const long = await store.createBooking({ professionalId: ana.id, serviceId: color.id, start: at("09:00"), ...client });
    await store.createBooking({ professionalId: ana.id, serviceId: color.id, start: at("13:00"), ...client });
    const moved = await store.moveBooking(long.id, at("10:00")); // overlaps its own old time: allowed
    expect(moved.start).toEqual(at("10:00"));
    expect(moved.end).toEqual(at("12:00"));
    expect(moved.cancelToken).toBe(long.cancelToken);
    await expect(store.moveBooking(long.id, at("12:30"))).rejects.toBeInstanceOf(SlotTakenError);
    expect((await store.getBooking(long.id))?.start).toEqual(at("10:00"));
    await expect(store.moveBooking(randomUUID(), at("10:00"))).rejects.toBeInstanceOf(NotFoundError);
    await store.cancelBooking(long.cancelToken);
    await expect(store.moveBooking(long.id, at("09:00"))).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lets exactly one caller claim a reminder, and release lets it be claimed again", async () => {
    const { store, cut, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    expect(b.reminderSentAt).toBeNull();
    const claims = await Promise.all(Array.from({ length: 5 }, () => store.claimReminder(b.id, new Date("2026-12-06T07:00:00Z"))));
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect((await store.getBooking(b.id))?.reminderSentAt).toEqual(new Date("2026-12-06T07:00:00Z"));
    await store.releaseReminder(b.id);
    expect((await store.getBooking(b.id))?.reminderSentAt).toBeNull();
    expect(await store.claimReminder(b.id, new Date())).toBe(true);
  });

  it("never claims reminders for cancelled or unknown bookings", async () => {
    const { store, cut, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    await store.cancelBooking(b.cancelToken);
    expect(await store.claimReminder(b.id, new Date())).toBe(false);
    expect(await store.claimReminder(randomUUID(), new Date())).toBe(false);
    expect(await store.claimReminder("nope", new Date())).toBe(false);
    await store.releaseReminder("nope");
  });

  it("clears the reminder mark when a booking moves", async () => {
    const { store, cut, ana, client } = await setup(make);
    const b = await store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), ...client });
    await store.claimReminder(b.id, new Date());
    const moved = await store.moveBooking(b.id, at("12:00"));
    expect(moved.reminderSentAt).toBeNull();
    expect(await store.claimReminder(b.id, new Date())).toBe(true);
  });

  it("lets exactly one of many simultaneous requests win the same slot", async () => {
    const { store, cut, ana, client } = await setup(make);
    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        store.createBooking({ professionalId: ana.id, serviceId: cut.id, start: at("09:00"), clientName: `Client ${i}`, clientEmail: `c${i}@example.com` }),
      ),
    );
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    for (const a of attempts) {
      if (a.status === "rejected") expect(a.reason).toBeInstanceOf(SlotTakenError);
    }
    expect(await store.listBookings(ana.id, at("00:00"), at("23:59"))).toHaveLength(1);
    void client;
  });
});

describe("database guard (DrizzleStore only)", () => {
  it("rejects an overlap at the SQL level even when the application check is bypassed", async () => {
    const { store, db, close } = await createTestStore();
    closers.push(close);
    const cut = await store.createService({ name: "Cut", durationMin: 60 });
    const ana = await store.createProfessional({ name: "Ana", serviceIds: [cut.id] });
    const { bookings } = await import("./schema");
    const row = {
      professionalId: ana.id,
      serviceId: cut.id,
      clientName: "A",
      clientEmail: "a@example.com",
    };
    await db.insert(bookings).values({ ...row, startsAt: at("09:00"), endsAt: at("10:00") });
    const err = await db
      .insert(bookings)
      .values({ ...row, startsAt: at("09:30"), endsAt: at("10:30") })
      .then(() => null, (e: unknown) => e as { code?: string; cause?: { code?: string } });
    expect(err?.cause?.code ?? err?.code).toBe("23P01"); // exclusion_violation
    // Cancelled bookings do not block the time.
    await db.insert(bookings).values({ ...row, startsAt: at("09:30"), endsAt: at("10:30"), status: "cancelled" });
  });
});
