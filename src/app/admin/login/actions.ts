"use server";

import { redirect } from "next/navigation";
import { loginThrottle, login } from "@/lib/auth";
import type { AdminState } from "../(panel)/actions";

export async function loginAction(_prev: AdminState | null, formData: FormData): Promise<AdminState> {
  const result = await login(String(formData.get("password") ?? ""));
  if (result === "ok") redirect("/admin");
  if (result === "locked") {
    const minutes = Math.ceil(loginThrottle.retryAfterMs(Date.now()) / 60_000);
    return { errors: [`Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`] };
  }
  if (result === "unconfigured") return { errors: ["Admin is not configured on this server."] };
  return { errors: ["Wrong password."] };
}
