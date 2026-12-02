import type { BusinessConfig } from "@/booking/config";
import { addDays, localDateOf, localToUtc } from "@/core/time";
import { bookingEmail, type EmailKind } from "@/email/templates";
import type { EmailSender } from "@/email/types";
import type { BookingRecord, Store } from "@/store/types";

export interface NotifyDeps {
  store: Store;
  sender: EmailSender;
  cfg: BusinessConfig;
  /** Public address of the app, for the cancel link. */
  baseUrl: string;
}

async function send(deps: NotifyDeps, booking: BookingRecord, kind: EmailKind): Promise<void> {
  const [services, professionals] = await Promise.all([deps.store.listServices(), deps.store.listProfessionals()]);
  await deps.sender.send(
    bookingEmail({
      kind,
      businessName: deps.cfg.name,
      timeZone: deps.cfg.timeZone,
      clientName: booking.clientName,
      clientEmail: booking.clientEmail,
      serviceName: services.find((s) => s.id === booking.serviceId)?.name ?? "Appointment",
      professionalName: professionals.find((p) => p.id === booking.professionalId)?.name ?? "our team",
      start: booking.start,
      cancelUrl: `${deps.baseUrl}/booking/${booking.cancelToken}`,
    }),
  );
}

/**
 * Sends the confirmation or "moved" email. A failure is logged and reported as
 * false, never thrown: the booking itself already succeeded.
 */
export async function notifyBooking(deps: NotifyDeps, booking: BookingRecord, kind: "confirmed" | "moved"): Promise<boolean> {
  try {
    await send(deps, booking, kind);
    return true;
  } catch (err) {
    // Log the booking id and the error text only, never the client's address.
    console.error(`[email] ${kind} email failed for booking ${booking.id}: ${err instanceof Error ? err.message : "unknown error"}`);
    return false;
  }
}

export interface ReminderSummary {
  /** Confirmed bookings for tomorrow that had no reminder yet. */
  checked: number;
  sent: number;
  /** Send failed; the mark was released so the next run retries. */
  failed: number;
  /** Another run claimed the booking first. */
  skipped: number;
}

/**
 * Emails every confirmed booking that starts tomorrow (business time zone) and
 * has not been reminded. Safe to run twice: the claim is atomic, so each booking
 * is emailed once, and a failed send is released to be retried by the next run.
 */
export async function runReminders(deps: NotifyDeps, now: Date): Promise<ReminderSummary> {
  const { timeZone } = deps.cfg;
  const tomorrow = addDays(localDateOf(now, timeZone), 1);
  const from = localToUtc(tomorrow, 0, timeZone);
  const to = localToUtc(addDays(tomorrow, 1), 0, timeZone);

  // A booking that began before midnight (overlaps the range) is not "tomorrow's".
  const due = (await deps.store.listAllBookings(from, to)).filter((b) => b.start >= from && !b.reminderSentAt);
  const summary: ReminderSummary = { checked: due.length, sent: 0, failed: 0, skipped: 0 };

  for (const booking of due) {
    if (!(await deps.store.claimReminder(booking.id, now))) {
      summary.skipped++;
      continue;
    }
    try {
      await send(deps, booking, "reminder");
      summary.sent++;
    } catch (err) {
      await deps.store.releaseReminder(booking.id);
      summary.failed++;
      console.error(`[email] reminder failed for booking ${booking.id}: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  }
  return summary;
}
