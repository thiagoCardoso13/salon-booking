"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createBookingAction, type FormState } from "./actions";

interface Props {
  serviceId: string;
  professionalId: string;
  start: string;
  backHref: string;
}

const input =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-300";

export function BookingForm({ serviceId, professionalId, start, backHref }: Props) {
  const [state, action, pending] = useActionState<FormState | null, FormData>(createBookingAction, null);

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="professionalId" value={professionalId} />
      <input type="hidden" name="start" value={start} />

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {state.error}{" "}
          <Link href={backHref} className="font-medium underline">
            Choose another time
          </Link>
        </p>
      )}

      <div>
        <label htmlFor="clientName" className="mb-1 block text-sm font-medium">
          Your name
        </label>
        <input id="clientName" name="clientName" autoComplete="name" defaultValue={state?.values?.clientName} className={input} aria-invalid={!!state?.fieldErrors?.clientName} />
        {state?.fieldErrors?.clientName && <p className="mt-1 text-sm text-red-700 dark:text-red-300">{state.fieldErrors.clientName}</p>}
      </div>

      <div>
        <label htmlFor="clientEmail" className="mb-1 block text-sm font-medium">
          Email
        </label>
        <input id="clientEmail" name="clientEmail" type="email" autoComplete="email" defaultValue={state?.values?.clientEmail} className={input} aria-invalid={!!state?.fieldErrors?.clientEmail} />
        {state?.fieldErrors?.clientEmail && <p className="mt-1 text-sm text-red-700 dark:text-red-300">{state.fieldErrors.clientEmail}</p>}
      </div>

      {(state?.fieldErrors?.start || state?.fieldErrors?.serviceId || state?.fieldErrors?.professionalId) && (
        <p className="text-sm text-red-700 dark:text-red-300">This link is not valid. Please start again.</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {pending ? "Booking…" : "Confirm booking"}
      </button>
      <p className="text-xs text-zinc-500">We only keep your name and email to manage this booking.</p>
    </form>
  );
}
