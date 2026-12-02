import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginThrottle } from "./throttle";
import { MIN_SECRET_LENGTH, SESSION_COOKIE, SESSION_HOURS, createSessionToken, passwordMatches, verifySessionToken } from "./session";

const g = globalThis as { __loginThrottle?: LoginThrottle };
export const loginThrottle = (g.__loginThrottle ??= new LoginThrottle());

/** Admin needs both OWNER_PASSWORD and a long SESSION_SECRET. Without them it stays locked. */
export function adminConfig(): { password: string; secret: string } | null {
  const password = process.env.OWNER_PASSWORD ?? "";
  const secret = process.env.SESSION_SECRET ?? "";
  if (!password || secret.length < MIN_SECRET_LENGTH) return null;
  return { password, secret };
}

/** Call at the top of every admin page and every admin server action. */
export async function requireOwner(): Promise<void> {
  const config = adminConfig();
  if (!config) redirect("/admin/login");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token, config.secret))) redirect("/admin/login");
}

export type LoginResult = "ok" | "wrong" | "locked" | "unconfigured";

export async function login(password: string): Promise<LoginResult> {
  const config = adminConfig();
  if (!config) return "unconfigured";
  const now = Date.now();
  if (loginThrottle.retryAfterMs(now) > 0) return "locked";
  if (!passwordMatches(password, config.password)) {
    loginThrottle.recordFailure(now);
    return "wrong";
  }
  loginThrottle.recordSuccess();
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(config.secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return "ok";
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
