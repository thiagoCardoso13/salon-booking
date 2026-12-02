import "server-only";
import { business } from "@/booking/config";
import { getSender, siteUrl } from "@/email";
import { getStore } from "@/store";
import type { NotifyDeps } from "./service";

export async function getNotifyDeps(): Promise<NotifyDeps> {
  return { store: await getStore(), sender: getSender(), cfg: business, baseUrl: siteUrl() };
}
