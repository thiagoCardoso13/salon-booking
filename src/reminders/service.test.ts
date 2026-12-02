import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessConfig } from "@/booking/config";
import type { EmailMessage, EmailSender } from "@/email/types";
import { MemoryStore } from "@/store/memory";
import { notifyBooking, runReminders, type NotifyDeps } from "./service";

const cfg: BusinessConfig = { name: "Studio Elche", timeZone: "Europe/Madrid", bufferMin: 0, stepMin: 30, minNoticeMin: 0, horizonDays: 21 };

class FakeSender implements EmailSender {
  sent: EmailMessage[] = [];
  failNext = 0;
  async send(m: EmailMessage) {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("provider down");
    }
    this.sent.push(m);
  }
}

// Monday 7 Dec 2026, 08:00 in Madrid. "Tomorrow" is Tuesday 8 Dec.
const NOW = new Date("2026-12-07T07:00:00Z");

let store: MemoryStore;
let sender: FakeSender;
let deps: NotifyDeps;
let ids: { service: string; ana: string };

async function book(startIso: string, name = "Maria") {
  return store.createBooking({ professionalId: ids.ana, serviceId: ids.service, start: new Date(startIso), clientName: name, clientEmail: `${name.toLowerCase()}@example.com` });
}

beforeEach(async () => {
  store = new MemoryStore();
  sender = new FakeSender();
  deps = { store, sender, cfg, baseUrl: "https://salon.example" };
  const service = await store.createService({ name: "Haircut", durationMin: 60 });
  const ana = await store.createProfessional({ name: "Ana", serviceIds: [service.id] });
  ids = { service: service.id, ana: ana.id };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("runReminders", () => {
  it("emails tomorrow's bookings only", async () => {
    await book("2026-12-07T15:00:00Z", "Today");
    await book("2026-12-08T09:00:00Z", "Tomorrow");
    await book("2026-12-09T09:00:00Z", "Later");
    const summary = await runReminders(deps, NOW);
    expect(summary).toEqual({ checked: 1, sent: 1, failed: 0, skipped: 0 });
    expect(sender.sent.map((m) => m.to)).toEqual(["tomorrow@example.com"]);
    expect(sender.sent[0].subject).toBe("Reminder: Haircut, Tuesday 8 December at 10:00");
  });

  it("includes the private cancel link", async () => {
    const b = await book("2026-12-08T09:00:00Z");
    await runReminders(deps, NOW);
    expect(sender.sent[0].text).toContain(`https://salon.example/booking/${b.cancelToken}`);
  });

  it("sends each reminder once, however many times it runs", async () => {
    await book("2026-12-08T09:00:00Z");
    await runReminders(deps, NOW);
    const again = await runReminders(deps, new Date(NOW.getTime() + 3600_000));
    expect(again).toEqual({ checked: 0, sent: 0, failed: 0, skipped: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  it("sends once when two runs overlap", async () => {
    await book("2026-12-08T09:00:00Z");
    await book("2026-12-08T11:00:00Z", "Other");
    const [a, b] = await Promise.all([runReminders(deps, NOW), runReminders(deps, NOW)]);
    expect(sender.sent).toHaveLength(2);
    expect(a.sent + b.sent).toBe(2);
    expect(a.skipped + b.skipped).toBeGreaterThan(0);
  });

  it("releases a failed send and retries it on the next run", async () => {
    await book("2026-12-08T09:00:00Z");
    sender.failNext = 1;
    expect(await runReminders(deps, NOW)).toMatchObject({ sent: 0, failed: 1 });
    expect(sender.sent).toHaveLength(0);
    expect(await runReminders(deps, NOW)).toMatchObject({ sent: 1, failed: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  it("keeps going after one failure and does not log the client's email", async () => {
    await book("2026-12-08T08:00:00Z", "First");
    await book("2026-12-08T10:00:00Z", "Second");
    sender.failNext = 1;
    expect(await runReminders(deps, NOW)).toMatchObject({ sent: 1, failed: 1 });
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).toContain("reminder failed for booking");
    expect(logged).not.toContain("@example.com");
  });

  it("skips cancelled bookings", async () => {
    const b = await book("2026-12-08T09:00:00Z");
    await store.cancelBooking(b.cancelToken);
    expect(await runReminders(deps, NOW)).toMatchObject({ checked: 0, sent: 0 });
  });

  it("reminds again after a reminded booking is moved to tomorrow", async () => {
    const b = await book("2026-12-09T09:00:00Z");
    await runReminders(deps, new Date("2026-12-08T07:00:00Z")); // reminds for Dec 9
    expect(sender.sent).toHaveLength(1);
    await store.moveBooking(b.id, new Date("2026-12-10T09:00:00Z"));
    await runReminders(deps, new Date("2026-12-09T07:00:00Z")); // now Dec 10 is tomorrow
    expect(sender.sent).toHaveLength(2);
  });

  it("uses the local date: late evening UTC is already the next day in Madrid", async () => {
    await book("2026-12-09T09:00:00Z"); // Wed 9 Dec 10:00 local
    // 23:30 UTC on Mon 7 Dec is 00:30 on Tue 8 Dec in Madrid, so tomorrow is Wed 9 Dec.
    expect(await runReminders(deps, new Date("2026-12-07T23:30:00Z"))).toMatchObject({ sent: 1 });
  });

  it("handles the short day when clocks go forward (2026-03-29)", async () => {
    await book("2026-03-29T21:30:00Z", "Late"); // 23:30 local on the 29th
    await book("2026-03-29T22:30:00Z", "Midnight"); // 00:30 local on the 30th, not tomorrow
    const summary = await runReminders(deps, new Date("2026-03-28T08:00:00Z"));
    expect(summary.sent).toBe(1);
    expect(sender.sent[0].to).toBe("late@example.com");
  });

  it("does not double-send a booking that started before tomorrow and overlaps its start", async () => {
    // 23:30 to 00:30 local: begins today, so it is not tomorrow's.
    await book("2026-12-07T22:30:00Z", "Overnight"); // 23:30 local Dec 7
    expect(await runReminders(deps, NOW)).toMatchObject({ checked: 0 });
  });
});

describe("notifyBooking", () => {
  it("sends a confirmation with the service and professional names", async () => {
    const b = await book("2026-12-08T09:00:00Z");
    expect(await notifyBooking(deps, b, "confirmed")).toBe(true);
    expect(sender.sent[0].subject).toBe("Booking confirmed: Haircut, Tuesday 8 December at 10:00");
    expect(sender.sent[0].text).toContain("With: Ana");
  });

  it("returns false instead of throwing when the provider fails", async () => {
    const b = await book("2026-12-08T09:00:00Z");
    sender.failNext = 1;
    expect(await notifyBooking(deps, b, "moved")).toBe(false);
  });
});
