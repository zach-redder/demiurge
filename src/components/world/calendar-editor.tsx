"use client";

import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { SaveIndicator, type SaveState } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/inputs";
import { useToast } from "@/components/ui/toast";
import { messageOf } from "@/lib/api";
import { formatDate, type FullCalendar } from "@/lib/calendar";
import { createEra, updateCalendar } from "@/server/actions/stories";
import { useWorld } from "./context";

const swap = <T,>(list: T[], i: number, by: number) => { const next = [...list], [x] = next.splice(i, 1); next.splice(i + by, 0, x); return next; };
/** An era in the middle needs a length, or nothing after it could be placed. */
const closed = (c: FullCalendar): FullCalendar => ({ ...c, eras: c.eras.map((e, i) => ({ ...e, years: e.years ?? (i < c.eras.length - 1 ? 100 : null) })) });

export function CalendarEditor() {
  const { calendar } = useWorld(), toast = useToast(), [draft, setDraft] = useState<FullCalendar | null>(null), [state, setState] = useState<SaveState>("saved"), [name, setName] = useState(""), [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), c = draft ?? calendar;
  const waiting = useRef<FullCalendar | null>(null);
  const flush = async () => {
    clearTimeout(timer.current);
    const next = waiting.current;
    if (!next) return;
    waiting.current = null;
    try {
      await updateCalendar({ ...next, eras: next.eras.map(({ id, years, countsDown }) => ({ id, years, countsDown })) });
      if (!waiting.current) setState("saved");
    } catch (e) { waiting.current ??= next; setState("offline"); toast({ title: "The calendar wasn’t saved", description: messageOf(e), error: true }); }
  };
  const last = useRef(flush);
  useEffect(() => { last.current = flush; });
  useEffect(() => () => void last.current(), []);
  const set = (patch: Partial<FullCalendar>) => {
    const next = closed({ ...c, ...patch });
    setDraft(next);
    // A name being retyped is briefly empty; that isn't worth saving.
    if ([next.partName, next.dayName, next.yearName, ...next.parts.map((p) => p.name)].some((n) => !n.trim())) return;
    waiting.current = next; setState("saving"); clearTimeout(timer.current); timer.current = setTimeout(() => void last.current(), 700);
  };
  const add = async () => { setBusy(true); try { await flush(); await createEra(name.trim()); setDraft(null); setName(""); } catch (e) { toast({ title: "The era wasn’t added", description: messageOf(e), error: true }); } finally { setBusy(false); } };
  const whole = (v: string, least = 1) => Math.max(least, Math.round(Number(v) || least));
  const sample = c.eras.at(-1);
  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-8 md:px-12">
      <div className="flex items-center justify-between"><Button asChild size="sm" look="quiet"><Link href="/settings"><ArrowLeftIcon aria-hidden className="size-4" />Settings</Link></Button><SaveIndicator state={state} /></div>
      <h1 className="mt-4 font-display text-display-sm font-semibold md:text-display">Calendar</h1>
      <p className="mt-2 max-w-measure font-reading text-prose text-muted">{sample ? `Dates read like this: ${formatDate(c, { era: sample.id, year: 12, ...(c.parts.length ? { part: 0, day: 3 } : {}) })}.` : "Name the ages of your world, and every page can have a date."}</p>
      <section aria-labelledby="eras" className="mt-12">
        <h2 id="eras" className="font-display text-section font-semibold">Eras, oldest first</h2>
        {c.eras.length > 0 && <ol className="mt-4 rounded-card border bg-panel shadow-lit">
          {c.eras.map((e, i) => (
            <li key={e.id} data-accent={e.accent ?? "brass"} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 last:border-b-0">
              <span aria-hidden className="size-2 rounded-full bg-accent" />
              <Link href={`/e/${e.id}`} className="min-w-menu grow font-display text-section font-semibold transition-colors hover:text-brass">{e.title}</Link>
              <span className="flex items-center gap-2 text-ui-sm text-muted">
                <span className="w-24"><Input aria-label={`Length of ${e.title} in ${c.yearName.toLowerCase()}s`} type="number" min={1} placeholder="Open" value={e.years ?? ""} onChange={(v) => set({ eras: c.eras.map((x) => (x.id === e.id ? { ...x, years: v.target.value === "" ? null : whole(v.target.value) } : x)) })} /></span>years
              </span>
              <Checkbox label="Counts down" checked={Boolean(e.countsDown)} onCheckedChange={(on) => set({ eras: c.eras.map((x) => (x.id === e.id ? { ...x, countsDown: on === true, years: x.years ?? (on === true ? 100 : null) } : x)) })} />
              <span className="flex">
                <IconButton label={`Move ${e.title} earlier`} disabled={!i} onClick={() => set({ eras: swap(c.eras, i, -1) })}><ArrowUpIcon /></IconButton>
                <IconButton label={`Move ${e.title} later`} disabled={i === c.eras.length - 1} onClick={() => set({ eras: swap(c.eras, i, 1) })}><ArrowDownIcon /></IconButton>
                <IconButton label={`Take ${e.title} out of the calendar`} onClick={() => { const before = c.eras; set({ eras: c.eras.filter((x) => x.id !== e.id) }); toast({ title: `${e.title} is out of the calendar`, description: "Its page and the dates that use it are kept.", action: { label: "Undo", onClick: () => set({ eras: before }) } }); }}><TrashIcon /></IconButton>
              </span>
            </li>
          ))}
        </ol>}
        <form className="mt-4 flex max-w-dialog gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void add(); }}>
          <Input aria-label="Name of a new era" placeholder="Name an era" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" look="primary" loading={busy} disabled={!name.trim()}>Add era</Button>
        </form>
        <p className="mt-3 max-w-measure text-ui-sm text-muted">Each era gets a page of its own. Leave the last one’s length empty if it hasn’t ended. When a length changes, every date after it moves along.</p>
      </section>
      <section aria-labelledby="year" className="mt-12">
        <h2 id="year" className="font-display text-section font-semibold">The year</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Field label="A year is called">{(p) => <Input {...p} maxLength={40} value={c.yearName} onChange={(e) => set({ yearName: e.target.value })} />}</Field>
          <Field label="A part of it is called">{(p) => <Input {...p} maxLength={40} value={c.partName} onChange={(e) => set({ partName: e.target.value })} />}</Field>
          <Field label="A day is called">{(p) => <Input {...p} maxLength={40} value={c.dayName} onChange={(e) => set({ dayName: e.target.value })} />}</Field>
        </div>
        <ol className="mt-6 grid max-w-dialog gap-2">
          {c.parts.map((p, i) => (
            <li key={i} className="flex items-center gap-2">
              <Input aria-label={`Name of ${c.partName.toLowerCase()} ${i + 1}`} maxLength={60} value={p.name} onChange={(e) => set({ parts: c.parts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <span className="w-24 shrink-0"><Input aria-label={`Days in ${p.name}`} type="number" min={1} value={p.days} onChange={(e) => set({ parts: c.parts.map((x, j) => (j === i ? { ...x, days: whole(e.target.value) } : x)) })} /></span><span className="text-ui-sm text-muted">days</span>
              <IconButton label={`Remove ${p.name}`} onClick={() => set({ parts: c.parts.filter((_, j) => j !== i) })}><TrashIcon /></IconButton>
            </li>
          ))}
        </ol>
        <Button data-edits size="sm" className="mt-3" onClick={() => set({ parts: [...c.parts, { name: `${c.partName} ${c.parts.length + 1}`, days: 30 }] })}><PlusIcon aria-hidden className="size-4" />Add a part</Button>
      </section>
    </div>
  );
}
