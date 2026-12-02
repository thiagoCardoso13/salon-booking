import { connection } from "next/server";
import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { getStore } from "@/store";
import { Loading } from "../../../_shell";
import { AdminForm, inputClass } from "../../_components";
import { createServiceAction, updateServiceAction } from "../actions";

export const metadata = { title: "Services · Owner", robots: { index: false } };

export default function ServicesPage() {
  return (
    <section>
      <h1 className="mb-6 text-lg font-semibold">Services</h1>
      <Suspense fallback={<Loading />}>
        <Services />
      </Suspense>
    </section>
  );
}

const label = "mb-1 block text-xs font-medium text-zinc-500";

function Fields({ name = "", durationMin = "", price = "" }: { name?: string; durationMin?: number | ""; price?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
      <div>
        <label className={label}>Name</label>
        <input name="name" defaultValue={name} required className={inputClass} />
      </div>
      <div>
        <label className={label}>Minutes</label>
        <input name="durationMin" type="number" min={5} max={480} step={5} defaultValue={durationMin} required className={inputClass} />
      </div>
      <div>
        <label className={label}>Price (€)</label>
        <input name="price" inputMode="decimal" defaultValue={price} required className={inputClass} />
      </div>
    </div>
  );
}

async function Services() {
  await connection();
  await requireOwner();
  const services = await (await getStore()).listServices();

  return (
    <div className="space-y-8">
      <ul className="space-y-4">
        {services.map((s) => (
          <li key={s.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <AdminForm action={updateServiceAction.bind(null, s.id)} submit="Save">
              <Fields name={s.name} durationMin={s.durationMin} price={(s.priceCents / 100).toFixed(2)} />
            </AdminForm>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="mb-3 font-medium">Add a service</h2>
        <AdminForm action={createServiceAction} submit="Add service" resetOnSuccess>
          <Fields />
        </AdminForm>
      </div>
      <p className="text-xs text-zinc-500">Changing a service does not change bookings that already exist.</p>
    </div>
  );
}
