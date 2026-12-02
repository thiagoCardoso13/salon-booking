import Link from "next/link";
import { business } from "@/booking/config";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">{business.name}</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Book a haircut, color or beard trim in under a minute. No account needed.
      </p>
      <div>
        <Link
          href="/book"
          className="inline-block rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Book an appointment
        </Link>
      </div>
      <p className="text-xs text-zinc-500">Demo project with fictional data. Bookings reset when the server restarts.</p>
    </div>
  );
}
