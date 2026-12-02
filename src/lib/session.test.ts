import { describe, expect, it } from "vitest";
import { createSessionToken, passwordMatches, verifySessionToken } from "./session";

const SECRET = "a-test-secret-that-is-long-enough-for-hs256!";
const NOW = new Date("2026-12-07T10:00:00Z");

describe("session token", () => {
  it("verifies a fresh token", async () => {
    const t = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(t, SECRET, NOW)).toBe(true);
  });

  it("expires after 8 hours", async () => {
    const t = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(t, SECRET, new Date(NOW.getTime() + 7.9 * 3600_000))).toBe(true);
    expect(await verifySessionToken(t, SECRET, new Date(NOW.getTime() + 8.1 * 3600_000))).toBe(false);
  });

  it("rejects a wrong secret, a tampered token, and missing input", async () => {
    const t = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(t, SECRET + "x", NOW)).toBe(false);
    const [h, p, s] = t.split(".");
    const forged = [h, Buffer.from(JSON.stringify({ role: "owner", exp: 9999999999 })).toString("base64url"), s].join(".");
    expect(p).not.toBe(forged.split(".")[1]);
    expect(await verifySessionToken(forged, SECRET, NOW)).toBe(false);
    expect(await verifySessionToken(undefined, SECRET, NOW)).toBe(false);
    expect(await verifySessionToken("garbage", SECRET, NOW)).toBe(false);
  });

  it("rejects an unsigned token (alg none)", async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${enc({ alg: "none", typ: "JWT" })}.${enc({ role: "owner", exp: 9999999999 })}.`;
    expect(await verifySessionToken(unsigned, SECRET, NOW)).toBe(false);
  });

  it("refuses short secrets", async () => {
    await expect(createSessionToken("short", NOW)).rejects.toThrow();
    expect(await verifySessionToken("x.y.z", "short", NOW)).toBe(false);
  });
});

describe("passwordMatches", () => {
  it("accepts only the exact password and never an empty one", () => {
    expect(passwordMatches("right", "right")).toBe(true);
    expect(passwordMatches("wrong", "right")).toBe(false);
    expect(passwordMatches("", "")).toBe(false);
    expect(passwordMatches("right ", "right")).toBe(false);
  });
});
