import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { business } from "@/booking/config";
import { formatDateTime, formatDuration } from "@/lib/format";
import { getStore } from "@/store";
import { Loading, Shell } from "../../_shell";
import { cancelBookingAction } from "./actions";

export const metadata = { title: `Your booking · ${business.name}`, robots: { index: false } };

export default function BookingPage(props: PageProps<"/booking/[token]">) {
  return (
    <Shell title="Your booking">
      <Suspense fallback={<Loading />}>
        <Booking params={props.params} />
      </Suspense>
    </Shell>
  );
}

async function Booking({ params }: { params: PageProps<"/booking/[token]">["params"] }) {
  const { token } = await params;
  const store = await getStore();
  const booking = await store.getBookingByToken(token);
  if (!booking) notFound();

  const [services, professionals] = await Promise.all([store.listServices(), store.listProfessionals()]);
  const service = services.find((s) => s.id === booking.serviceId);
  const professional = professionals.find((p) => p.id === booking.professionalId);
  const cancelled = booking.status === "cancelled";

  return (
    <div className="space-y-6">
      <p
        role="status"
        className={`rounded-lg p-3 text-sm ${cancelled ? "bg-zinc-100 text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200" : "bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"}`}
      >
        {cancelled ? "This booking was cancelled." : "Your booking is confirmed."}
      </p>

      <dl className="space-y-1 rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
        <Row label="Service" value={service ? `${service.name} · ${formatDuration(service.durationMin)}` : "—"} />
        <Row label="With" value={professional?.name ?? "—"} />
        <Row label="When" value={formatDateTime(booking.start, business.timeZone)} />
        <Row label="Name" value={booking.clientName} />
        <Row label="Email" value={booking.clientEmail} />
      </dl>

      {cancelled ? (
        <Link href="/book" className="font-medium underline">
          Book another time
        </Link>
      ) : (
        <form action={cancelBookingAction.bind(null, token)} className="space-y-2">
          <button type="submit" className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-950">
            Cancel this booking
          </button>
          <p className="text-xs text-zinc-500">Keep this page&apos;s link: it is the only way to cancel.</p>
        </form>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
