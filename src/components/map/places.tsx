"use client";

import { useMemo, useState } from "react";
import { FlagIcon } from "@phosphor-icons/react/dist/ssr";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/inputs";
import { Select } from "@/components/ui/pickers";
import { useMap } from "./context";

const ALL = "all", SHOWN = 200;
/** Everything on the map as a list, which is also the way around it without a mouse. */
export function Places() {
  const { model, look, chosen, choose, entryOf } = useMap(), [q, setQ] = useState(""), [type, setType] = useState(ALL);
  const rows = useMemo(() => {
    const all = [...model.regions, ...model.bodies, ...model.movers.filter((m) => m.label), ...model.paths].map((x) => ({ id: x.id, entryId: x.entryId, label: x.label }));
    return [...new Map(all.map((r) => [r.id, r])).values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [model]);
  const typeIds = new Map(rows.flatMap((r) => { const e = entryOf(r.entryId); return e ? [[e.typeId, look(r.entryId).name] as const] : []; }));
  const want = q.trim().toLowerCase(), found = rows.filter((r) => (type === ALL || entryOf(r.entryId)?.typeId === type) && (!want || r.label.toLowerCase().includes(want) || entryOf(r.entryId)?.title.toLowerCase().includes(want)));
  return (
    <div className="grid gap-3">
      <SearchInput aria-label="Find a place" placeholder="Find a place" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) choose(found[0], true); }} />
      {typeIds.size > 1 && <Select aria-label="Kind of place" value={type} onValueChange={setType} options={[{ value: ALL, label: "Every kind" }, ...[...typeIds].map(([value, label]) => ({ value, label }))]} />}
      <p className="text-ui-xs text-muted" role="status">{found.length === 1 ? "1 on the map" : `${found.length} on the map`}</p>
      <ul className="-mx-2">
        {found.slice(0, SHOWN).map((r) => { const l = look(r.entryId); return (
          <li key={r.id}>
            <button type="button" data-accent={l.accent} aria-current={chosen?.id === r.id || undefined} onClick={() => choose(r, true)} className={cx("flex min-h-8 w-full items-center gap-3 rounded-control px-2 py-1 text-left text-ui-sm transition-colors hover:bg-raised max-md:min-h-touch", chosen?.id === r.id && "bg-raised text-accent")}>
              <Icon name={l.icon} className="size-4 shrink-0 text-accent" /><span className="min-w-0 grow truncate">{r.label || "Untitled"}</span>{entryOf(r.entryId)?.flagged && <FlagIcon aria-label="Flagged" className="size-4 shrink-0 text-ember" />}
            </button>
          </li>
        ); })}
      </ul>
      {found.length > SHOWN && <p className="text-ui-xs text-faint">Type more of the name to see the rest.</p>}
      {!found.length && <p className="text-ui-sm text-muted">{rows.length ? "Nothing here has that name. It may be hidden by a layer or by the year you chose." : "Nothing is on the map yet."}</p>}
    </div>
  );
}
