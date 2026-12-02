import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { business } from "@/booking/config";
import { availableSlots } from "@/booking/service";
import { localDateOf } from "@/core/time";
import { formatDateTime, formatDuration, formatPrice } from "@/lib/format";
import { getStore } from "@/store";
import { Loading, Shell } from "../../_shell";
import { BookingForm } from "./booking-form";

export const metadata = { title: `Confirm your booking · ${business.name}`, robots: { index: false } };

const paramsSchema = z.object({
  service: z.uuid(),
  professional: z.uuid(),
  start: z.iso.datetime(),
});

export default function ConfirmPage(props: PageProps<"/book/confirm">) {
  return (
    <Shell title="Confirm your booking">
      <Suspense fallback={<Loading />}>
        <Details searchParams={props.searchParams} />
      </Suspense>
    </Shell>
  );
}

async function Details({ searchParams }: { searchParams: PageProps<"/book/confirm">["searchParams"] }) {
  await connection(); // availability depends on the current time, so render at request time
  const raw = await searchParams;
  const parsed = paramsSchema.safeParse({
    service: typeof raw.service === "string" ? raw.service : undefined,
    professional: typeof raw.professional === "string" ? raw.professional : undefined,
    start: typeof raw.start === "string" ? raw.start : undefined,
  });
  if (!parsed.success) return <Problem message="This link is not valid." />;

  const { service: serviceId, professional: professionalId } = parsed.data;
  const start = new Date(parsed.data.start);
  const store = await getStore();
  const [services, professionals] = await Promise.all([store.listServices(), store.listProfessionals()]);
  const service = services.find((s) => s.id === serviceId);
  const professional = professionals.find((p) => p.id === professionalId && p.serviceIds.includes(serviceId));
  if (!service || !professional) return <Problem message="This link is not valid." />;

  const backHref = `/book?${new URLSearchParams({ service: service.id, professional: professional.id, date: localDateOf(start, business.timeZone) })}`;
  const slots = await availableSlots(store, business, { professionalId, serviceId, date: localDateOf(start, business.timeZone) }, new Date());
  if (!slots.some((s) => s.getTime() === start.getTime())) {
    return <Problem message="That time is no longer available." backHref={backHref} />;
  }

  return (
    <div className="space-y-6">
      <dl className="space-y-1 rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">Service</dt>
          <dd>
            {service.name} · {formatDuration(service.durationMin)} · {formatPrice(service.priceCents)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">With</dt>
          <dd>{professional.name}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-zinc-500">When</dt>
          <dd>{formatDateTime(start, business.timeZone)}</dd>
        </div>
      </dl>
      <BookingForm serviceId={service.id} professionalId={professional.id} start={start.toISOString()} backHref={backHref} />
    </div>
  );
}

function Problem({ message, backHref = "/book" }: { message: string; backHref?: string }) {
  return (
    <p>
      {message}{" "}
      <Link href={backHref} className="font-medium underline">
        Choose a time
      </Link>
    </p>
  );
}
