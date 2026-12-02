import "server-only";
import { ConsoleSender, NoopSender, ResendSender } from "./senders";
import type { EmailSender } from "./types";

export function getSender(): EmailSender {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) return new ResendSender(key, from);
  return process.env.NODE_ENV === "production" ? new NoopSender() : new ConsoleSender();
}

/** Public address of the app, used to build the cancel link inside emails. */
export function siteUrl(): string {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
