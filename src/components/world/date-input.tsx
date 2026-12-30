"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { controlClass, Input } from "@/components/ui/inputs";
import { Select } from "@/components/ui/pickers";
import type { WorldDate } from "@/lib/calendar";
import { isWhen, precisionOf, seasons, type When } from "@/lib/release";
import { useWorld } from "./context";

const WHOLE = "all";
/** A date in the world's own calendar: an era and a year, then as exact as you like. */
export function WorldDateInput({ label, value, onChange }: { label: string; value: WorldDate | null; onChange: (d: WorldDate | null) => void }) {
  const { calendar: c } = useWorld();
  if (!c.eras.length) return <p className="text-ui-sm text-muted">Dates need a calendar. <Link href="/settings/calendar" className="text-brass underline underline-offset-4">Name your first era</Link></p>;
  const era = value?.era ?? c.eras.at(-1)!.id, set = (patch: Partial<WorldDate>) => { const next = { era, year: 1, ...value, ...patch }; if (next.part === undefined) delete next.day; onChange(next); };
  const part = value?.part === undefined ? undefined : c.parts[value.part];
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-ui-sm font-medium">{label}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Select aria-label={`${label}: era`} value={era} onValueChange={(v) => set({ era: v })} options={[...c.eras.map((e) => ({ value: e.id, label: e.title })), ...(c.eras.some((e) => e.id === era) ? [] : [{ value: era, label: "A removed era" }])]} />
        <Input aria-label={`${label}: ${c.yearName.toLowerCase()}`} type="number" step={1} placeholder={c.yearName} value={value?.year ?? ""} onChange={(e) => (e.target.value === "" ? onChange(null) : set({ year: Math.round(Number(e.target.value)) }))} />
        {value && c.parts.length > 0 && <Select aria-label={`${label}: ${c.partName.toLowerCase()}`} value={value.part === undefined ? WHOLE : String(value.part)} onValueChange={(v) => set(v === WHOLE ? { part: undefined, day: undefined } : { part: Number(v), day: undefined })} options={[{ value: WHOLE, label: `Any ${c.partName.toLowerCase()}` }, ...c.parts.map((p, i) => ({ value: String(i), label: p.name }))]} />}
        {part && <Input aria-label={`${label}: ${c.dayName.toLowerCase()}`} type="number" min={1} max={part.days} placeholder={`${c.dayName}, 1 to ${part.days}`} value={value?.day ?? ""} onChange={(e) => set({ day: e.target.value === "" ? undefined : Math.min(part.days, Math.max(1, Math.round(Number(e.target.value)))) })} />}
      </div>
      {value && <Button size="sm" look="quiet" className="justify-self-start" onClick={() => onChange(null)}>Clear</Button>}
    </fieldset>
  );
}

const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, i))));
/** A real date that may be as rough as a year. */
export function WhenInput({ label, value, onChange, quiet }: { label: string; value: When | null; onChange: (w: When | null) => void; quiet?: boolean }) {
  const good = isWhen(value) ? value : null, year = good?.slice(0, 4) ?? "", rest = good?.slice(5, 7) ?? "", day = good && precisionOf(good) === "day" ? good.slice(8) : "";
  const say = (y: string, r: string, d = "") => { const w = [y, r, d && d.padStart(2, "0")].filter(Boolean).join("-"); onChange(isWhen(w) ? w : isWhen(`${y}-${r}`) ? `${y}-${r}` : y); };
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      <input aria-label={`${label}: year`} type="number" min={1000} max={9999} placeholder="Year" key={year || "none"} defaultValue={year} className={`${controlClass} h-8 px-2 max-md:h-touch ${quiet ? "text-ui-sm" : ""}`}
        onChange={(e) => { const y = e.target.value; if (/^\d{4}$/.test(y) && y !== year) say(y, rest, day); }} onBlur={(e) => { if (e.target.value === "" && value) onChange(null); else e.target.value = year; }} />
      {good && /^\d/.test(rest) && <input aria-label={`${label}: day`} type="number" min={1} max={31} placeholder="Any day" value={day.replace(/^0/, "")} className={`${controlClass} h-8 px-2 max-md:h-touch ${quiet ? "text-ui-sm" : ""}`} onChange={(e) => say(year, rest, e.target.value.slice(0, 2))} />}
      {good && <div className="col-span-2"><Select aria-label={`${label}: season or month`} value={rest || WHOLE} onValueChange={(v) => say(year, v === WHOLE ? "" : v)} options={[{ value: WHOLE, label: "Any time" }, ...seasons.map((s, i) => ({ value: `S${i + 1}`, label: s })), ...months.map((m, i) => ({ value: String(i + 1).padStart(2, "0"), label: m }))]} /></div>}
    </div>
  );
}
