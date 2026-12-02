import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { business } from "@/booking/config";
import { dateSchema } from "@/booking/schema";
import { bookableDays } from "@/booking/service";
import { requireOwner } from "@/lib/auth";
import { formatDateTime, formatDay, formatTime } from "@/lib/format";
import { getStore } from "@/store";
import { Loading } from "../../../../../_shell";
import { moveBookingAction } from "../../../actions";

export const metadata = { title: "Move booking · Owner", robots: { index: false } };

export default function MovePage(props: PageProps<"/admin/bookings/[id]/move">) {
  return (
    <Suspense fallback={<Loading />}>
      <Move params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const chip = "block rounded-lg border px-3 py-2 text-sm border-zinc-200 hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300";

async function Move({ params, searchParams }: { params: PageProps<"/admin/bookings/[id]/move">["params"]; searchParams: PageProps<"/admin/bookings/[id]/move">["searchParams"] }) {
  await connection();
  await requireOwner();
  const { id } = await params;
  const raw = await searchParams;
  const store = await getStore();
  const booking = await store.getBooking(id);
  if (!booking || booking.status !== "confirmed") notFound();

  const [services, people] = await Promise.all([store.listServices(), store.listProfessionals()]);
  const service = services.find((s) => s.id === booking.serviceId);
  const person = people.find((p) => p.id === booking.professionalId);
  const lengthMin = (booking.end.getTime() - booking.start.getTime()) / 60_000;

  const days = (
    await bookableDays(store, business, { professionalId: booking.professionalId, serviceId: booking.serviceId, ignoreBookingId: id, durationMin: lengthMin }, new Date())
  ).filter((d) => d.slots.length > 0);
  const asked = dateSchema.safeParse(typeof raw.date === "string" ? raw.date : "");
  const selected = days.find((d) => asked.success && d.date === asked.data);

  return (
    <section className="space-y-6">
      <div>
        <Link href="/admin" className="text-sm text-zinc-500 underline">
          ← Agenda
        </Link>
        <h1 className="mt-1 text-lg font-semibold">Move booking</h1>
        <p className="text-sm text-zinc-500">
          {booking.clientName} · {service?.name} with {person?.name} · now {formatDateTime(booking.start, business.timeZone)}
        </p>
      </div>

      {raw.error === "taken" && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          That time is not available any more. Pick another one.
        </p>
      )}

      <div>
        <h2 className="mb-3 font-medium">Choose a day</h2>
        {days.length === 0 ? (
          <p className="text-sm text-zinc-500">No free times in the next {business.horizonDays} days.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {days.map((d) => (
              <li key={d.date}>
                <Link href={`/admin/bookings/${id}/move?date=${d.date}`} aria-current={d.date === selected?.date ? "true" : undefined} className={`${chip} ${d.date === selected?.date ? "!border-zinc-900 font-medium dark:!border-zinc-100" : ""}`}>
                  {formatDay(d.date)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selected && (
        <div>
          <h2 className="mb-3 font-medium">Choose a time on {formatDay(selected.date, "long")}</h2>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {selected.slots.map((slot) => (
              <li key={slot.toISOString()}>
                <form action={moveBookingAction.bind(null, id, slot.toISOString())}>
                  <button type="submit" className={`${chip} w-full text-center`}>
                    {formatTime(slot, business.timeZone)}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
