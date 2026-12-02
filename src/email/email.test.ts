import { describe, expect, it, vi } from "vitest";
import { ConsoleSender, ResendSender } from "./senders";
import { bookingEmail, escapeHtml, type EmailContext } from "./templates";

const ctx = (over: Partial<EmailContext> = {}): EmailContext => ({
  kind: "confirmed",
  businessName: "Studio Elche",
  timeZone: "Europe/Madrid",
  clientName: "Maria",
  clientEmail: "maria@example.com",
  serviceName: "Haircut",
  professionalName: "Ana",
  start: new Date("2026-12-07T09:00:00Z"),
  cancelUrl: "https://salon.example/booking/abc",
  ...over,
});

describe("bookingEmail", () => {
  it("writes the time in the business time zone and includes the cancel link", () => {
    const m = bookingEmail(ctx());
    expect(m.to).toBe("maria@example.com");
    expect(m.subject).toBe("Booking confirmed: Haircut, Monday 7 December at 10:00");
    expect(m.text).toContain("Monday 7 December at 10:00 (Europe/Madrid)");
    expect(m.text).toContain("https://salon.example/booking/abc");
    expect(m.html).toContain('href="https://salon.example/booking/abc"');
  });

  it("has a different headline and subject per kind", () => {
    expect(bookingEmail(ctx({ kind: "reminder" })).subject).toMatch(/^Reminder: /);
    expect(bookingEmail(ctx({ kind: "reminder" })).text).toContain("tomorrow");
    expect(bookingEmail(ctx({ kind: "moved" })).subject).toMatch(/^Booking moved: /);
  });

  it("escapes client-controlled text in the HTML part", () => {
    const m = bookingEmail(ctx({ clientName: '<script>alert("x")</script>' }));
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
  });

  it("keeps the subject on one line even if a name contains line breaks", () => {
    const m = bookingEmail(ctx({ serviceName: "Cut\r\nBcc: evil@example.com" }));
    expect(m.subject).not.toMatch(/[\r\n]/);
  });

  it("shows summer time correctly", () => {
    expect(bookingEmail(ctx({ start: new Date("2026-07-07T07:00:00Z") })).text).toContain("at 09:00");
  });
});

describe("escapeHtml", () => {
  it("escapes the five dangerous characters", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  });
});

describe("ResendSender", () => {
  const message = bookingEmail(ctx());

  it("posts the message to the Resend API with the key in the header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await new ResendSender("re_test_key", "Studio <hello@salon.example>", fetchMock).send(message);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer re_test_key");
    expect(JSON.parse(init.body)).toMatchObject({ from: "Studio <hello@salon.example>", to: ["maria@example.com"], subject: message.subject });
  });

  it("throws on a rejected message without leaking the key or the body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"to":"maria@example.com"}', { status: 422 }));
    const err = await new ResendSender("re_secret", "a@b.c", fetchMock).send(message).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Email provider rejected the message (HTTP 422)");
    expect((err as Error).message).not.toContain("re_secret");
  });

  it("propagates network failures", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(new ResendSender("k", "a@b.c", fetchMock).send(message)).rejects.toThrow("fetch failed");
  });
});

describe("ConsoleSender", () => {
  it("prints instead of sending", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await new ConsoleSender().send(bookingEmail(ctx()));
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
