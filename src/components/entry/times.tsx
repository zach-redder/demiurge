"use client";

import { HourglassIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { useWorld } from "@/components/world/context";
import { WorldDateInput } from "@/components/world/date-input";
import { formatDate, startOf, type StateChange, type Times, type WorldDate } from "@/lib/calendar";

/** What beginning and ending mean for the kinds of page where "from" and "until" sound wrong. */
const words: Record<string, [string, string]> = { character: ["Born", "Died"], event: ["Began", "Ended"], piece: ["Story begins", "Story ends"] };
export const timeWords = (key?: string) => words[key ?? ""] ?? ["From", "Until"];

function StateDialog({ state, onClose, onSave }: { state: StateChange | null; onClose: () => void; onSave: (s: StateChange) => void }) {
  const [label, setLabel] = useState(state?.label ?? ""), [note, setNote] = useState(state?.note ?? ""), [at, setAt] = useState<WorldDate | null>(state?.at ?? null);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={state ? "Edit this change" : "Something changes"} description="A gate drifts, a world goes quiet, a house falls.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (at && label.trim()) { onSave({ id: state?.id ?? crypto.randomUUID(), at, label: label.trim(), ...(note.trim() ? { note: note.trim() } : {}) }); onClose(); } }}>
        <Field label="What changes">{(c) => <Input {...c} autoFocus maxLength={300} value={label} onChange={(e) => setLabel(e.target.value)} />}</Field>
        <WorldDateInput label="When" value={at} onChange={setAt} />
        <Field label="Note">{(c) => <Textarea {...c} rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Button type="submit" look="primary" disabled={!at || !label.trim()} className="justify-self-end">{state ? "Save change" : "Add change"}</Button>
      </form>
    </Dialog>
  );
}

export function TimesCard({ value, onChange, typeKey }: { value: Times; onChange: (t: Times) => void; typeKey?: string }) {
  const { calendar } = useWorld(), [open, setOpen] = useState<"from" | "to" | null>(null), [state, setState] = useState<StateChange | "new" | null>(null), names = timeWords(typeKey);
  const states = [...(value.states ?? [])].sort((a, b) => (startOf(calendar, a.at) ?? Infinity) - (startOf(calendar, b.at) ?? Infinity));
  const set = (patch: Partial<Times>) => onChange(Object.fromEntries(Object.entries({ ...value, ...patch }).filter(([, v]) => (Array.isArray(v) ? v.length : v))) as Times);
  const from = startOf(calendar, value.from), to = startOf(calendar, value.to), backwards = from !== null && to !== null && to < from;
  return (
    <section aria-label="In the world’s time" className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit">
      <h2 className="mb-1 flex items-center gap-2 text-muted"><HourglassIcon aria-hidden className="size-4" />In the world’s time</h2>
      <dl>
        {(["from", "to"] as const).map((k, i) => (
          <div key={k} className="grid grid-cols-5 gap-3">
            <dt className="col-span-2 py-1 text-muted">{names[i]}</dt>
            <dd className="col-span-3"><button type="button" aria-label={`${names[i]}: ${value[k] ? formatDate(calendar, value[k]) : "no date"}. Change`} onClick={() => setOpen(k)} className={`-mx-2 w-full rounded-control px-2 py-1 text-left transition-colors hover:bg-raised max-md:min-h-touch ${value[k] ? "" : "text-faint"}`}>{value[k] ? formatDate(calendar, value[k]) : "No date"}</button></dd>
          </div>
        ))}
      </dl>
      {backwards && <p data-accent="ember" className="mt-1 text-accent">This ends before it begins.</p>}
      {states.length > 0 && <ol className="mt-2 border-t pt-2">
        {states.map((s) => (
          <li key={s.id} className="group flex items-start gap-1">
            <button type="button" onClick={() => setState(s)} className="-mx-2 min-w-0 grow rounded-control px-2 py-1 text-left transition-colors hover:bg-raised"><span className="block">{s.label}</span><span className="block text-ui-xs text-muted">{formatDate(calendar, s.at)}</span></button>
            <button type="button" aria-label={`Remove ${s.label}`} onClick={() => set({ states: value.states!.filter((x) => x.id !== s.id) })} className="mt-1 grid size-6 shrink-0 place-items-center rounded-control text-faint opacity-0 transition hover:text-text focus-visible:opacity-100 group-hover:opacity-100 max-md:size-touch max-md:opacity-100"><XIcon aria-hidden className="size-3" /></button>
          </li>
        ))}
      </ol>}
      <button data-edits type="button" onClick={() => setState("new")} className="mt-1 flex h-6 items-center gap-1 rounded-control text-faint transition-colors hover:text-text max-md:h-touch"><PlusIcon aria-hidden className="size-3" />Add a change</button>
      <Dialog open={open !== null} onOpenChange={(o) => { if (!o) setOpen(null); }} title={open ? names[open === "from" ? 0 : 1] : ""} footer={<Button look="primary" onClick={() => setOpen(null)}>Done</Button>}>
        {open && <WorldDateInput label="Date" value={value[open] ?? null} onChange={(d) => set({ [open]: d ?? undefined })} />}
      </Dialog>
      {state && <StateDialog state={state === "new" ? null : state} onClose={() => setState(null)} onSave={(s) => set({ states: [...(value.states ?? []).filter((x) => x.id !== s.id), s] })} />}
    </section>
  );
}
