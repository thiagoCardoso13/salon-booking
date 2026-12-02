import { connection } from "next/server";
import { passwordMatches } from "@/lib/session";
import { getNotifyDeps } from "@/reminders/deps";
import { runReminders } from "@/reminders/service";

/**
 * Daily job (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET the endpoint stays closed, so nobody can trigger emails.
 */
export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (!passwordMatches(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json(await runReminders(await getNotifyDeps(), new Date()));
}
