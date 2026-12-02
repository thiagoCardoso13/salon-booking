import type { EmailMessage, EmailSender } from "./types";

/** Development sender: prints the email instead of sending it. */
export class ConsoleSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.log(`[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }
}

/** Used in production when no provider is configured. Logs nothing personal. */
export class NoopSender implements EmailSender {
  async send(): Promise<void> {
    console.warn("[email] RESEND_API_KEY or EMAIL_FROM is not set, so no email was sent");
  }
}

/** Sends through the Resend HTTP API. No SDK needed, only fetch. */
export class ResendSender implements EmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
    });
    if (!res.ok) {
      // Only the status goes into the error: the body or headers could echo personal data or secrets.
      throw new Error(`Email provider rejected the message (HTTP ${res.status})`);
    }
  }
}
