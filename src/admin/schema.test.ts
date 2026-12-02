import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { dayOffSchema, formatHm, hoursField, parseEuros, parseHoursForm, professionalFormSchema, serviceFormSchema } from "./schema";

describe("parseEuros", () => {
  it("accepts whole numbers, decimals and a decimal comma", () => {
    expect(parseEuros("25")).toBe(2500);
    expect(parseEuros("25.5")).toBe(2550);
    expect(parseEuros(" 12,30 ")).toBe(1230);
    expect(parseEuros("0")).toBe(0);
    expect(parseEuros("19.99")).toBe(1999);
  });

  it("rejects everything else", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "12 €", "123456"]) expect(parseEuros(bad)).toBeNull();
  });
});

describe("serviceFormSchema", () => {
  it("converts the form values", () => {
    expect(serviceFormSchema.parse({ name: " Haircut ", durationMin: "45", price: "25,50" })).toEqual({ name: "Haircut", durationMin: 45, price: 2550 });
  });

  it("rejects bad durations and prices", () => {
    expect(serviceFormSchema.safeParse({ name: "Cut", durationMin: "7", price: "10" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ name: "Cut", durationMin: "0", price: "10" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ name: "Cut", durationMin: "500", price: "10" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ name: "Cut", durationMin: "", price: "10" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ name: "Cut", durationMin: "30", price: "ten" }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ name: "C", durationMin: "30", price: "10" }).success).toBe(false);
  });
});

describe("professionalFormSchema", () => {
  it("needs a name and at least one service id", () => {
    expect(professionalFormSchema.safeParse({ name: "Ana", serviceIds: [randomUUID()] }).success).toBe(true);
    expect(professionalFormSchema.safeParse({ name: "Ana", serviceIds: [] }).success).toBe(false);
    expect(professionalFormSchema.safeParse({ name: "Ana", serviceIds: ["x"] }).success).toBe(false);
  });
});

describe("dayOffSchema", () => {
  it("accepts real dates only", () => {
    expect(dayOffSchema.safeParse("2026-12-25").success).toBe(true);
    expect(dayOffSchema.safeParse("2026-02-30").success).toBe(false);
    expect(dayOffSchema.safeParse("").success).toBe(false);
  });
});

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

describe("parseHoursForm", () => {
  it("reads blocks per weekday and skips empty ones", () => {
    const { hours, errors } = parseHoursForm(
      form({
        [hoursField(1, 1, "start")]: "09:00",
        [hoursField(1, 1, "end")]: "13:00",
        [hoursField(1, 2, "start")]: "16:00",
        [hoursField(1, 2, "end")]: "20:00",
        [hoursField(0, 1, "start")]: "10:00",
        [hoursField(0, 1, "end")]: "14:00",
      }),
    );
    expect(errors).toEqual([]);
    expect(hours).toEqual({
      1: [{ start: 540, end: 780 }, { start: 960, end: 1200 }],
      0: [{ start: 600, end: 840 }],
    });
  });

  it("reports half-filled, reversed and malformed blocks with the day name", () => {
    const { hours, errors } = parseHoursForm(
      form({
        [hoursField(2, 1, "start")]: "09:00",
        [hoursField(3, 1, "start")]: "15:00",
        [hoursField(3, 1, "end")]: "12:00",
        [hoursField(4, 1, "start")]: "9am",
        [hoursField(4, 1, "end")]: "17:00",
      }),
    );
    expect(errors).toEqual([
      "Tuesday: fill both the start and the end time",
      "Wednesday: the end must be after the start",
      "Thursday: use times like 09:00",
    ]);
    expect(hours).toEqual({});
  });

  it("merges overlapping blocks", () => {
    const { hours } = parseHoursForm(
      form({
        [hoursField(5, 1, "start")]: "09:00",
        [hoursField(5, 1, "end")]: "12:00",
        [hoursField(5, 2, "start")]: "11:00",
        [hoursField(5, 2, "end")]: "14:00",
      }),
    );
    expect(hours[5]).toEqual([{ start: 540, end: 840 }]);
  });
});

describe("formatHm", () => {
  it("pads hours and minutes", () => {
    expect(formatHm(540)).toBe("09:00");
    expect(formatHm(0)).toBe("00:00");
    expect(formatHm(1439)).toBe("23:59");
  });
});
