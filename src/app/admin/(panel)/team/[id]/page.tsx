import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BLOCKS_PER_DAY, WEEK, formatHm, hoursField } from "@/admin/schema";
import { requireOwner } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { getStore } from "@/store";
import { Loading } from "../../../../_shell";
import { AdminForm, inputClass } from "../../../_components";
import { addDayOffAction, removeDayOffAction, saveHoursAction, updateProfessionalAction } from "../../actions";
import { ServiceChecklist } from "../checklist";

export const metadata = { title: "Team member · Owner", robots: { index: false } };

export default function MemberPage(props: PageProps<"/admin/team/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Member params={props.params} />
    </Suspense>
  );
}

async function Member({ params }: { params: PageProps<"/admin/team/[id]">["params"] }) {
  await connection();
  await requireOwner();
  const { id } = await params;
  const store = await getStore();
  const [people, services] = await Promise.all([store.listProfessionals(), store.listServices()]);
  const person = people.find((p) => p.id === id);
  if (!person) notFound();
  const { weeklyHours, daysOff } = await store.getSchedule(id);

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin/team" className="text-sm text-zinc-500 underline">
          ← Team
        </Link>
        <h1 className="mt-1 text-lg font-semibold">{person.name}</h1>
      </div>

      <section>
        <h2 className="mb-3 font-medium">Details</h2>
        <AdminForm action={updateProfessionalAction.bind(null, id)} submit="Save details">
          <div className="max-w-sm">
            <label className="mb-1 block text-xs font-medium text-zinc-500">Name</label>
            <input name="name" defaultValue={person.name} required className={inputClass} />
          </div>
          <ServiceChecklist services={services} selected={person.serviceIds} />
        </AdminForm>
      </section>

      <section>
        <h2 className="mb-1 font-medium">Weekly hours</h2>
        <p className="mb-3 text-sm text-zinc-500">Up to two blocks per day (for example morning and afternoon). Leave a day empty when closed. Times are in Madrid time.</p>
        <AdminForm action={saveHoursAction.bind(null, id)} submit="Save hours">
          <div className="space-y-2">
            {WEEK.map(({ weekday, name }) => (
              <div key={weekday} className="grid grid-cols-[6rem_1fr] items-center gap-3">
                <span className="text-sm">{name}</span>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {Array.from({ length: BLOCKS_PER_DAY }, (_, i) => i + 1).map((block) => {
                    const interval = weeklyHours[weekday]?.[block - 1];
                    return (
                      <span key={block} className="flex items-center gap-2">
                        <input type="time" name={hoursField(weekday, block, "start")} defaultValue={interval ? formatHm(interval.start) : ""} aria-label={`${name} block ${block} start`} className={`${inputClass} w-28`} />
                        <span className="text-zinc-500">to</span>
                        <input type="time" name={hoursField(weekday, block, "end")} defaultValue={interval ? formatHm(interval.end) : ""} aria-label={`${name} block ${block} end`} className={`${inputClass} w-28`} />
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </AdminForm>
        <p className="mt-3 text-xs text-zinc-500">Changing hours does not move or cancel bookings that already exist.</p>
      </section>

      <section>
        <h2 className="mb-3 font-medium">Days off</h2>
        {daysOff.length === 0 ? (
          <p className="mb-3 text-sm text-zinc-500">None.</p>
        ) : (
          <ul className="mb-4 flex flex-wrap gap-2">
            {daysOff.map((d) => (
              <li key={d}>
                <form action={removeDayOffAction.bind(null, id, d)} className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-800">
                  {formatDay(d)}
                  <button type="submit" aria-label={`Remove ${d}`} className="text-zinc-500 hover:text-red-700">
                    ✕
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <AdminForm action={addDayOffAction.bind(null, id)} submit="Add day off" resetOnSuccess className="flex flex-wrap items-start gap-3">
          <input type="date" name="date" required aria-label="Day off date" className={`${inputClass} w-44`} />
        </AdminForm>
      </section>
    </div>
  );
}
