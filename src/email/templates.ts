import { formatDateTime } from "@/lib/format";
import type { EmailMessage } from "./types";

export type EmailKind = "confirmed" | "moved" | "reminder";

export interface EmailContext {
  kind: EmailKind;
  businessName: string;
  timeZone: string;
  clientName: string;
  clientEmail: string;
  serviceName: string;
  professionalName: string;
  start: Date;
  /** Private link where the client can see and cancel the booking. */
  cancelUrl: string;
}

const HEADLINE: Record<EmailKind, string> = {
  confirmed: "Your booking is confirmed.",
  moved: "Your booking was moved to a new time.",
  reminder: "A reminder about your booking tomorrow.",
};

const SUBJECT: Record<EmailKind, string> = {
  confirmed: "Booking confirmed",
  moved: "Booking moved",
  reminder: "Reminder",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Header values must be one line. */
const oneLine = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();

export function bookingEmail(ctx: EmailContext): EmailMessage {
  const when = `${formatDateTime(ctx.start, ctx.timeZone)} (${ctx.timeZone})`;
  const rows: [string, string][] = [
    ["Service", ctx.serviceName],
    ["With", ctx.professionalName],
    ["When", when],
  ];

  const text = [
    `Hi ${ctx.clientName},`,
    "",
    HEADLINE[ctx.kind],
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `Need to cancel? Use this private link: ${ctx.cancelUrl}`,
    "",
    ctx.businessName,
  ].join("\n");

  const html = `<p>Hi ${escapeHtml(ctx.clientName)},</p>
<p>${HEADLINE[ctx.kind]}</p>
<table>${rows.map(([k, v]) => `<tr><td><strong>${k}</strong></td><td>${escapeHtml(v)}</td></tr>`).join("")}</table>
<p>Need to cancel? <a href="${escapeHtml(ctx.cancelUrl)}">Open your booking</a>.</p>
<p>${escapeHtml(ctx.businessName)}</p>`;

  return {
    to: ctx.clientEmail,
    subject: oneLine(`${SUBJECT[ctx.kind]}: ${ctx.serviceName}, ${formatDateTime(ctx.start, ctx.timeZone)}`),
    text,
    html,
  };
}
