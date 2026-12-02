import Link from "next/link";
import type { ReactNode } from "react";
import { business } from "@/booking/config";
import { logoutAction } from "./actions";

const link = "rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900";

/** Static chrome only. Every page and action below checks the session itself. */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
      <nav className="mb-8 flex flex-wrap items-center gap-1 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <span className="mr-3 font-semibold">{business.name} · Owner</span>
        <Link href="/admin" className={link}>
          Agenda
        </Link>
        <Link href="/admin/services" className={link}>
          Services
        </Link>
        <Link href="/admin/team" className={link}>
          Team
        </Link>
        <Link href="/book" className={`${link} text-zinc-500`}>
          Public page
        </Link>
        <form action={logoutAction} className="ml-auto">
          <button type="submit" className={link}>
            Log out
          </button>
        </form>
      </nav>
      {children}
    </div>
  );
}
