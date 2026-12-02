import { z } from "zod";

/** Validated on the server for every booking attempt. The client form is only a convenience. */
export const bookingInputSchema = z.object({
  serviceId: z.uuid(),
  professionalId: z.uuid(),
  start: z.iso.datetime(), // UTC instant, for example 2026-12-07T09:00:00.000Z
  clientName: z.string().trim().min(2, "Enter your name").max(80, "Name is too long"),
  clientEmail: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")).refine((v) => v.length <= 120, "Email is too long"),
});

export type BookingInput = z.infer<typeof bookingInputSchema>;

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Maps Zod issues to one message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
