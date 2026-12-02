import { createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "salon_owner";
export const SESSION_HOURS = 8;
export const MIN_SECRET_LENGTH = 32;

const key = (secret: string) => new TextEncoder().encode(secret);

/** Signed, expiring token proving the owner logged in. Contains no personal data. */
export async function createSessionToken(secret: string, now: Date = new Date()): Promise<string> {
  if (secret.length < MIN_SECRET_LENGTH) throw new Error(`SESSION_SECRET must have at least ${MIN_SECRET_LENGTH} characters`);
  return new SignJWT({ role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(now.getTime() / 1000) + SESSION_HOURS * 3600)
    .sign(key(secret));
}

export async function verifySessionToken(token: string | undefined, secret: string, now: Date = new Date()): Promise<boolean> {
  if (!token || secret.length < MIN_SECRET_LENGTH) return false;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"], currentDate: now });
    return payload.role === "owner";
  } catch {
    return false;
  }
}

/** Constant-time comparison. Hashing first makes both inputs the same length. */
export function passwordMatches(input: string, expected: string): boolean {
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
