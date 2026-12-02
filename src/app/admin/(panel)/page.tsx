import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { business } from "@/booking/config";
import { dateSchema } from "@/booking/schema";
import { addDays, localDateOf, localToUtc, weekdayOf } from "@/core/time";
import { requireOwner } from "@/lib/auth";
import { formatDay, formatDuration, formatTime } from "@/lib/format";
import { getStore } from "@/store";
import { ConfirmButton } from "../_components";
import { Loading } from "../../_shell";
import { cancelBookingAdminAction } from "./actions";

export const metadata = { title: "Agenda · Owner", robots: { index: false } };

export default function AgendaPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Loading />}>
      <Agenda searchParams={props.searchParams} />
    </Suspense>
  );
}

const nav = "rounded-lg border border-zinc-200 px-3 py-1.5 text-sm hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300";

async function Agenda({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection();
  await requireOwner();

  const raw = await searchParams;
  const today = localDateOf(new Date(), business.timeZone);
  const asked = dateSchema.safeParse(typeof raw.date === "string" ? raw.date : "");
  const date = asked.success && !Number.isNaN(Date.parse(asked.data)) ? asked.data : today;
  const view = raw.view === "week" ? "week" : "day";

  const first = view === "week" ? addDays(date, -((weekdayOf(date) + 6) % 7)) : date;
  const count = view === "week" ? 7 : 1;
  const step = view === "week" ? 7 : 1;
  const href = (d: string, v = view) => `/admin?date=${d}&view=${v}`;

  const store = await getStore();
  const [bookings, services, people] = await Promise.all([
    store.listAllBookings(localToUtc(first, 0, business.timeZone), localToUtc(addDays(first, count), 0, business.timeZone)),
    store.listServices(),
    store.listProfessionals(),
  ]);
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href={href(addDays(date, -step))} className={nav} aria-label="Previous">
          ←
        </Link>
        <Link href={href(today)} className={nav}>
          Today
        </Link>
        <Link href={href(addDays(date, step))} className={nav} aria-label="Next">
          →
        </Link>
        <h1 className="mx-2 text-lg font-semibold">
          {view === "week" ? `${formatDay(first)} – ${formatDay(addDays(first, 6))}` : formatDay(date, "long")}
        </h1>
        <span className="ml-auto flex gap-2">
          <Link href={href(date, "day")} className={nav} aria-current={view === "day" ? "true" : undefined}>
            Day
          </Link>
          <Link href={href(date, "week")} className={nav} aria-current={view === "week" ? "true" : undefined}>
            Week
          </Link>
        </span>
      </div>

      <p className="mb-4 text-sm text-zinc-500">
        {bookings.length} confirmed booking{bookings.length === 1 ? "" : "s"} · times in {business.timeZone}
      </p>

      <div className="space-y-6">
        {days.map((day) => {
          const list = bookings.filter((b) => localDateOf(b.start, business.timeZone) === day);
          return (
            <div key={day}>
              {view === "week" && <h2 className="mb-2 font-medium">{formatDay(day, "long")}</h2>}
              {list.length === 0 ? (
                <p className="text-sm text-zinc-500">No bookings.</p>
              ) : (
                <ul className="space-y-2">
                  {list.map((b) => {
                    const service = services.find((s) => s.id === b.serviceId);
                    const person = people.find((p) => p.id === b.professionalId);
                    return (
                      <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                        <span className="w-28 font-medium tabular-nums">
                          {formatTime(b.start, business.timeZone)}–{formatTime(b.end, business.timeZone)}
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="font-medium">{service?.name ?? "Service"}</span>
                          <span className="text-zinc-500">
                            {" "}
                            · {formatDuration((b.end.getTime() - b.start.getTime()) / 60_000)} · with {person?.name ?? "?"}
                          </span>
                          <br />
                          {b.clientName} · <a href={`mailto:${b.clientEmail}`} className="underline">{b.clientEmail}</a>
                        </span>
                        <Link href={`/admin/bookings/${b.id}/move`} className={nav}>
                          Move
                        </Link>
                        <form action={cancelBookingAdminAction.bind(null, b.id)}>
                          <ConfirmButton
                            message={`Cancel the booking of ${b.clientName}? This cannot be undone.`}
                            className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-950"
                          >
                            Cancel
                          </ConfirmButton>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
