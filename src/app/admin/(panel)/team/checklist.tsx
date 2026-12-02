import { formatDuration } from "@/lib/format";
import type { Service } from "@/store/types";

export function ServiceChecklist({ services, selected }: { services: Service[]; selected: string[] }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-zinc-500">Services they offer</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {services.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="serviceIds" value={s.id} defaultChecked={selected.includes(s.id)} />
            {s.name} <span className="text-zinc-500">({formatDuration(s.durationMin)})</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
