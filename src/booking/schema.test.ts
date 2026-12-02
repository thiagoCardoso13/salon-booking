import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { bookingInputSchema, fieldErrors } from "./schema";

const valid = () => ({
  serviceId: randomUUID(),
  professionalId: randomUUID(),
  start: "2026-12-07T09:00:00.000Z",
  clientName: "  Maria Lopez ",
  clientEmail: " Maria@Example.COM ",
});

describe("bookingInputSchema", () => {
  it("trims the name and normalizes the email", () => {
    const r = bookingInputSchema.parse(valid());
    expect(r.clientName).toBe("Maria Lopez");
    expect(r.clientEmail).toBe("maria@example.com");
  });

  it("reports one message per bad field", () => {
    const r = bookingInputSchema.safeParse({ ...valid(), clientName: "A", clientEmail: "nope", start: "tomorrow", serviceId: "x" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["clientEmail", "clientName", "serviceId", "start"]);
    }
  });

  it("rejects missing fields and oversize input", () => {
    expect(bookingInputSchema.safeParse({}).success).toBe(false);
    expect(bookingInputSchema.safeParse({ ...valid(), clientName: "x".repeat(81) }).success).toBe(false);
  });
});
