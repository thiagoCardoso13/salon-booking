import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { business } from "@/booking/config";
import { dateSchema } from "@/booking/schema";
import { bookableDays } from "@/booking/service";
import { formatDay, formatDuration, formatPrice, formatTime } from "@/lib/format";
import { getStore } from "@/store";
import { cardLink, Loading, Shell } from "../_shell";

export const metadata = { title: `Book an appointment · ${business.name}` };

const paramsSchema = z.object({
  service: z.uuid().optional().catch(undefined),
  professional: z.uuid().optional().catch(undefined),
  date: dateSchema.optional().catch(undefined),
});

export default function BookPage(props: PageProps<"/book">) {
  return (
    <Shell title="Book an appointment">
      <Suspense fallback={<Loading />}>
        <Steps searchParams={props.searchParams} />
      </Suspense>
    </Shell>
  );
}

function qs(params: Record<string, string | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  return `/book?${sp}`;
}

async function Steps({ searchParams }: { searchParams: PageProps<"/book">["searchParams"] }) {
  await connection(); // availability depends on the current time, so render at request time
  const raw = await searchParams;
  const { service: serviceId, professional: professionalId, date } = paramsSchema.parse({
    service: typeof raw.service === "string" ? raw.service : undefined,
    professional: typeof raw.professional === "string" ? raw.professional : undefined,
    date: typeof raw.date === "string" ? raw.date : undefined,
  });

  const store = await getStore();
  const [services, professionals] = await Promise.all([store.listServices(), store.listProfessionals()]);
  const service = services.find((s) => s.id === serviceId);

  // Step 1: choose a service.
  if (!service) {
    return (
      <section>
        <h2 className="mb-4 font-medium">1. Choose a service</h2>
        <ul className="space-y-3">
          {services.map((s) => (
            <li key={s.id}>
              <Link href={qs({ service: s.id })} className={cardLink}>
                <span className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-sm text-zinc-500">
                    {formatDuration(s.durationMin)} · {formatPrice(s.priceCents)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  // Step 2: choose a professional who offers it.
  const professional = professionals.find((p) => p.id === professionalId && p.serviceIds.includes(service.id));
  if (!professional) {
    const options = professionals.filter((p) => p.serviceIds.includes(service.id));
    return (
      <section>
        <p className="mb-1 text-sm text-zinc-500">
          {service.name} · {formatDuration(service.durationMin)} · {formatPrice(service.priceCents)}{" "}
          <Link href="/book" className="underline">
            change
          </Link>
        </p>
        <h2 className="mb-4 font-medium">2. Choose who you want to see</h2>
        <ul className="space-y-3">
          {options.map((p) => (
            <li key={p.id}>
              <Link href={qs({ service: service.id, professional: p.id })} className={cardLink}>
                <span className="font-medium">{p.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  // Steps 3 and 4: choose a day, then a time.
  const days = await bookableDays(store, business, { professionalId: professional.id, serviceId: service.id }, new Date());
  const available = days.filter((d) => d.slots.length > 0);
  const selected = available.find((d) => d.date === date);

  return (
    <section>
      <p className="mb-1 text-sm text-zinc-500">
        {service.name} with {professional.name}{" "}
        <Link href={qs({ service: service.id })} className="underline">
          change
        </Link>
      </p>
      <h2 className="mb-4 font-medium">3. Choose a day</h2>
      {available.length === 0 ? (
        <p className="text-zinc-500">No free times in the next {business.horizonDays} days. Please try another person.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {available.map((d) => (
            <li key={d.date}>
              <Link
                href={qs({ service: service.id, professional: professional.id, date: d.date })}
                aria-current={d.date === selected?.date ? "true" : undefined}
                className={`block rounded-lg border px-3 py-2 text-sm ${
                  d.date === selected?.date
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300"
                }`}
              >
                {formatDay(d.date)}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="mt-8">
          <h2 className="mb-4 font-medium">4. Choose a time on {formatDay(selected.date, "long")}</h2>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {selected.slots.map((slot) => (
              <li key={slot.toISOString()}>
                <Link
                  href={`/book/confirm?${new URLSearchParams({ service: service.id, professional: professional.id, start: slot.toISOString() })}`}
                  className="block rounded-lg border border-zinc-200 px-3 py-2 text-center text-sm hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300"
                >
                  {formatTime(slot, business.timeZone)}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">Times are shown in {business.timeZone}.</p>
        </div>
      )}
    </section>
  );
}
