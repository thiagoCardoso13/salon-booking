"use server";

import { redirect } from "next/navigation";
import { business } from "@/booking/config";
import { bookingInputSchema, fieldErrors } from "@/booking/schema";
import { bookSlot } from "@/booking/service";
import { getStore } from "@/store";
import { SlotTakenError } from "@/store/types";

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: { clientName: string; clientEmail: string };
}

export async function createBookingAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData);
  const values = { clientName: String(raw.clientName ?? ""), clientEmail: String(raw.clientEmail ?? "") };

  const parsed = bookingInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: fieldErrors(parsed.error), values };
  }

  let token: string;
  try {
    const booking = await bookSlot(
      await getStore(),
      business,
      { ...parsed.data, start: new Date(parsed.data.start) },
      new Date(),
    );
    token = booking.cancelToken;
  } catch (err) {
    if (err instanceof SlotTakenError) {
      return { error: "Sorry, that time was just taken. Please pick another one.", values };
    }
    throw err;
  }
  redirect(`/booking/${token}`);
}
