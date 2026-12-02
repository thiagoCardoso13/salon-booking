import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { getStore } from "@/store";
import { Loading } from "../../../_shell";
import { AdminForm, inputClass } from "../../_components";
import { createProfessionalAction } from "../actions";
import { ServiceChecklist } from "./checklist";

export const metadata = { title: "Team · Owner", robots: { index: false } };

export default function TeamPage() {
  return (
    <section>
      <h1 className="mb-6 text-lg font-semibold">Team</h1>
      <Suspense fallback={<Loading />}>
        <Team />
      </Suspense>
    </section>
  );
}

async function Team() {
  await connection();
  await requireOwner();
  const store = await getStore();
  const [people, services] = await Promise.all([store.listProfessionals(), store.listServices()]);

  return (
    <div className="space-y-8">
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id}>
            <Link
              href={`/admin/team/${p.id}`}
              className="flex items-baseline justify-between rounded-xl border border-zinc-200 p-4 hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-300"
            >
              <span className="font-medium">{p.name}</span>
              <span className="text-sm text-zinc-500">
                {p.serviceIds.map((id) => services.find((s) => s.id === id)?.name).filter(Boolean).join(", ") || "No services"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="mb-3 font-medium">Add a team member</h2>
        <AdminForm action={createProfessionalAction} submit="Add member" resetOnSuccess>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">Name</label>
            <input name="name" required className={inputClass} />
          </div>
          <ServiceChecklist services={services} selected={[]} />
        </AdminForm>
        <p className="mt-3 text-xs text-zinc-500">Set their weekly hours after adding them. Until then they have no free times.</p>
      </div>
    </div>
  );
}
