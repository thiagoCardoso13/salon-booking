"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ZodError } from "zod";
import { dayOffSchema, parseHoursForm, professionalFormSchema, serviceFormSchema } from "@/admin/schema";
import { business } from "@/booking/config";
import { availableSlots } from "@/booking/service";
import { localDateOf } from "@/core/time";
import { logout, requireOwner } from "@/lib/auth";
import { getNotifyDeps } from "@/reminders/deps";
import { notifyBooking } from "@/reminders/service";
import { getStore } from "@/store";
import { NotFoundError, SlotTakenError } from "@/store/types";

export interface AdminState {
  errors?: string[];
  saved?: boolean;
}

const messages = (e: ZodError) => e.issues.map((i) => i.message);
const saved = (): AdminState => {
  revalidatePath("/admin", "layout");
  return { saved: true };
};

/** Turns expected store errors into form messages. Anything else is a bug and is rethrown. */
async function run(fn: () => Promise<AdminState>): Promise<AdminState> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof NotFoundError) return { errors: ["That item no longer exists. Reload the page."] };
    if (err instanceof SlotTakenError) return { errors: ["That time is already taken."] };
    throw err;
  }
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function createServiceAction(_prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const parsed = serviceFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: messages(parsed.error) };
  return run(async () => {
    await (await getStore()).createService({ name: parsed.data.name, durationMin: parsed.data.durationMin, priceCents: parsed.data.price });
    return saved();
  });
}

export async function updateServiceAction(id: string, _prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const parsed = serviceFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: messages(parsed.error) };
  return run(async () => {
    await (await getStore()).updateService(id, { name: parsed.data.name, durationMin: parsed.data.durationMin, priceCents: parsed.data.price });
    return saved();
  });
}

function professionalInput(formData: FormData) {
  return professionalFormSchema.safeParse({ name: formData.get("name"), serviceIds: formData.getAll("serviceIds") });
}

export async function createProfessionalAction(_prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const parsed = professionalInput(formData);
  if (!parsed.success) return { errors: messages(parsed.error) };
  return run(async () => {
    await (await getStore()).createProfessional(parsed.data);
    return saved();
  });
}

export async function updateProfessionalAction(id: string, _prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const parsed = professionalInput(formData);
  if (!parsed.success) return { errors: messages(parsed.error) };
  return run(async () => {
    await (await getStore()).updateProfessional(id, parsed.data);
    return saved();
  });
}

export async function saveHoursAction(id: string, _prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const { hours, errors } = parseHoursForm(formData);
  if (errors.length > 0) return { errors };
  return run(async () => {
    await (await getStore()).setWeeklyHours(id, hours);
    return saved();
  });
}

export async function addDayOffAction(id: string, _prev: AdminState | null, formData: FormData): Promise<AdminState> {
  await requireOwner();
  const parsed = dayOffSchema.safeParse(String(formData.get("date") ?? ""));
  if (!parsed.success) return { errors: messages(parsed.error) };
  return run(async () => {
    const store = await getStore();
    const { daysOff } = await store.getSchedule(id);
    await store.setDaysOff(id, [...daysOff, parsed.data]);
    return saved();
  });
}

export async function removeDayOffAction(id: string, date: string) {
  await requireOwner();
  const store = await getStore();
  const { daysOff } = await store.getSchedule(id);
  await store.setDaysOff(id, daysOff.filter((d) => d !== date));
  revalidatePath("/admin", "layout");
}

export async function cancelBookingAdminAction(id: string) {
  await requireOwner();
  const store = await getStore();
  const booking = await store.getBooking(id);
  if (booking) await store.cancelBooking(booking.cancelToken);
  revalidatePath("/admin", "layout");
}

export async function moveBookingAction(id: string, startIso: string) {
  await requireOwner();
  const back = `/admin/bookings/${id}/move`;
  const start = new Date(startIso);
  const store = await getStore();
  const booking = await store.getBooking(id);
  if (!booking || booking.status !== "confirmed" || Number.isNaN(start.getTime())) redirect("/admin");

  const lengthMin = (booking.end.getTime() - booking.start.getTime()) / 60_000;
  const slots = await availableSlots(
    store,
    business,
    { professionalId: booking.professionalId, serviceId: booking.serviceId, date: localDateOf(start, business.timeZone), ignoreBookingId: id, durationMin: lengthMin },
    new Date(),
  );
  if (!slots.some((s) => s.getTime() === start.getTime())) redirect(`${back}?error=taken`);

  try {
    const moved = await store.moveBooking(id, start);
    after(async () => notifyBooking(await getNotifyDeps(), moved, "moved"));
  } catch (err) {
    if (err instanceof SlotTakenError) redirect(`${back}?error=taken`);
    throw err;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin?date=${localDateOf(start, business.timeZone)}`);
}
