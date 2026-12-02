import { hm } from "@/core/availability";
import type { Store } from "./types";

/** Fake data for a fictional salon. No real people or contact details. */
export async function seedDemo(store: Store): Promise<void> {
  const cut = await store.createService({ name: "Haircut", durationMin: 45, priceCents: 2500 });
  const color = await store.createService({ name: "Color", durationMin: 120, priceCents: 6000 });
  const beard = await store.createService({ name: "Beard trim", durationMin: 20, priceCents: 1200 });

  const ana = await store.createProfessional({ name: "Ana", serviceIds: [cut.id, color.id] });
  const leo = await store.createProfessional({ name: "Leo", serviceIds: [cut.id, beard.id] });
  const marta = await store.createProfessional({ name: "Marta", serviceIds: [color.id] });

  const morning = { start: hm("09:00"), end: hm("14:00") };
  const afternoon = { start: hm("16:00"), end: hm("20:00") };
  await store.setWeeklyHours(ana.id, {
    1: [morning, afternoon],
    2: [morning, afternoon],
    3: [morning, afternoon],
    4: [morning, afternoon],
    5: [morning],
  });
  await store.setWeeklyHours(leo.id, {
    2: [{ start: hm("10:00"), end: hm("14:00") }, afternoon],
    3: [{ start: hm("10:00"), end: hm("14:00") }, afternoon],
    4: [{ start: hm("10:00"), end: hm("14:00") }, afternoon],
    5: [{ start: hm("10:00"), end: hm("14:00") }, afternoon],
    6: [{ start: hm("10:00"), end: hm("14:00") }],
  });
  await store.setWeeklyHours(marta.id, {
    1: [morning],
    3: [morning],
    5: [morning, afternoon],
  });
}
