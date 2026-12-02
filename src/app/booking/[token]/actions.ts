"use server";

import { redirect } from "next/navigation";
import { getStore } from "@/store";

export async function cancelBookingAction(token: string) {
  await (await getStore()).cancelBooking(token);
  redirect(`/booking/${token}`);
}
