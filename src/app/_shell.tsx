import Link from "next/link";
import type { ReactNode } from "react";
import { business } from "@/booking/config";

export function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
      <header className="mb-8">
        <Link href="/" className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          {business.name}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      </header>
      <main>{children}</main>
    </div>
  );
}

export function Loading() {
  return <p className="text-zinc-500">Loading…</p>;
}

export const cardLink =
  "block rounded-xl border border-zinc-200 p-4 transition hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300";
