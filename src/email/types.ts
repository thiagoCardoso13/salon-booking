export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  /** Resolves when the provider accepted the message. Throws when it did not. */
  send(message: EmailMessage): Promise<void>;
}
