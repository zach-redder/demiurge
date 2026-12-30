"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { QuietInput, QuietText } from "@/components/entry/quiet";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { fileUrl } from "@/lib/api";
import type { Slot } from "@/lib/work";
import type { WorkPick } from "@/server/world/work";
import { useWork } from "./context";
import { reorder, useSort } from "./sort";

export function usePicks(sourceId: string, slot: Slot) {
  const { store, s } = useWork(), toast = useToast(), list = s.picks.filter((p) => p.sourceId === sourceId && p.slot === slot), order = (ids: string[]) => store.do({ op: "pick.order", sourceId, slot, ids });
  return {
    list, order, nudge: (p: WorkPick, by: number) => { const to = list[list.indexOf(p) + by]; if (to) order(reorder(list.map((x) => x.id), p.id, to.id, by > 0 ? "after" : "before")); },
    addFiles: (ids: string[]) => { if (ids.length) store.do(...ids.map((assetId) => ({ op: "pick.add" as const, id: crypto.randomUUID(), sourceId, assetId, slot }))); }, addPage: (targetId: string) => store.do({ op: "pick.add", id: crypto.randomUUID(), sourceId, targetId, slot }),
    save: (p: WorkPick, patch: { note?: string; spot?: string }) => store.do({ op: "pick.save", id: p.id, ...patch }),
    remove: (p: WorkPick, name: string) => { store.do({ op: "pick.remove", id: p.id }); toast({ title: `${name} was taken out`, description: "The file or page itself is still in the world.", action: { label: "Undo", onClick: () => store.do({ op: "pick.restore", id: p.id }) } }); },
  };
}
/** Saves once the typing stops being looked at, so each word isn't its own change. */
export function Later({ value, onSave, label, lines, max = 4000, className }: { value: string; onSave: (v: string) => void; label: string; lines?: boolean; max?: number; className?: string }) {
  const [text, setText] = useState<string | null>(null), done = () => { if (text !== null && text !== value) onSave(text); setText(null); }, p = { "aria-label": label, placeholder: label, maxLength: max, value: text ?? value, onBlur: done, className };
  return lines ? <QuietText lines {...p} onChange={(e) => setText(e.target.value)} /> : <QuietInput {...p} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
type Words = { title: string; empty: string; note: string; spot?: string; add: string };

/** Pictures in an order, each with words of its own for this piece. */
export function Pictures({ sourceId, slot, words, wide }: { sourceId: string; slot: Slot; words: Words; wide?: boolean }) {
  const { s } = useWork(), { list, order, nudge, addFiles, save, remove } = usePicks(sourceId, slot), [open, setOpen] = useState(false), drag = useSort(`pick-${sourceId}-${slot}`, { across: true, drop: (h, o, w) => order(reorder(list.map((x) => x.id), h, o, w)) });
  const picker = <MediaPicker open={open} onOpenChange={setOpen} kind="image" multiple onPick={addFiles} />, add = <Button data-edits look={list.length ? "secondary" : "primary"} onClick={() => setOpen(true)}><PlusIcon aria-hidden className="size-4" />{words.add}</Button>;
  if (!list.length) return <><EmptyState icon="image" title={words.title} action={add}>{words.empty}</EmptyState>{picker}</>;
  return (
    <>
      <ol className={cx("mb-6 grid gap-6 @palette:grid-cols-2", !wide && "@page:grid-cols-3")}>{list.map((p, i) => {
        const page = s.pages.find((x) => x.id === p.targetId), name = page?.title ?? "Picture";
        return (
          <li key={p.id} {...drag.row(p.id)} className="sortable sort-across relative grid content-start gap-2">
            {p.file ? <Picture id={p.file.id} alt={p.note || name} className="w-full rounded-card border" /> : <p className="rounded-card border border-dashed p-6 text-ui-sm text-muted">This picture is still uploading, or was removed.</p>}
            <div className="flex items-center justify-between gap-2 text-ui-sm">{page ? <EntryLink entry={page} /> : <span />}<span className="flex shrink-0"><IconButton label={`Move ${name} earlier`} disabled={!i} onClick={() => nudge(p, -1)}><ArrowUpIcon /></IconButton><IconButton label={`Move ${name} later`} disabled={i === list.length - 1} onClick={() => nudge(p, 1)}><ArrowDownIcon /></IconButton><IconButton label={`Take out ${name}`} onClick={() => remove(p, name)}><XIcon /></IconButton></span></div>
            <div><Later lines label={words.note} value={p.note} onSave={(note) => save(p, { note })} className="text-ui-sm" />{words.spot && <Later label={words.spot} max={300} value={p.spot} onSave={(spot) => save(p, { spot })} className="text-ui-sm text-muted" />}
              {p.file && <p className="mt-1 text-ui-xs text-faint">{p.file.by ? `By ${p.file.by}` : "No credit yet"}</p>}</div>
          </li>
        );
      })}</ol>
      {add}{picker}
    </>
  );
}
/** Versions of a recording, newest last, each playable where it stands. */
export function Recordings() {
  const { root, s } = useWork(), { list, nudge, addFiles, save, remove } = usePicks(root.id, "recording"), [open, setOpen] = useState(false);
  const picker = <MediaPicker open={open} onOpenChange={setOpen} kind="audio" multiple onPick={addFiles} />, add = <Button data-edits look={list.length ? "secondary" : "primary"} onClick={() => setOpen(true)}><PlusIcon aria-hidden className="size-4" />Add a recording</Button>;
  if (!list.length) return <><EmptyState icon="music" title="No recordings yet" action={add}>Demos, takes and mixes, kept in order with a note on what changed.</EmptyState>{picker}</>;
  return (
    <div className="mx-auto max-w-page"><ol className="mb-6 grid gap-3">{list.map((p, i) => { const page = s.pages.find((x) => x.id === p.targetId), name = p.spot || page?.title || "Recording"; return (
      <li key={p.id} className="grid gap-3 rounded-card border bg-panel p-4 shadow-lit @split:grid-cols-2 @split:items-center">
        <div className="min-w-0"><Later label="Version" max={300} value={p.spot} onSave={(spot) => save(p, { spot })} className="font-medium" /><Later lines label="What changed" value={p.note} onSave={(note) => save(p, { note })} className="text-ui-sm text-muted" />{page && <p className="mt-1 text-ui-xs"><EntryLink entry={page} /></p>}</div>
        <div className="flex min-w-0 items-center gap-1">{p.file && <audio controls preload="none" src={fileUrl(p.file.id)} aria-label={name} className="min-w-0 grow" />}<IconButton label={`Move ${name} up`} disabled={!i} onClick={() => nudge(p, -1)}><ArrowUpIcon /></IconButton><IconButton label={`Move ${name} down`} disabled={i === list.length - 1} onClick={() => nudge(p, 1)}><ArrowDownIcon /></IconButton><IconButton label={`Take out ${name}`} onClick={() => remove(p, name)}><XIcon /></IconButton></div>
      </li>); })}</ol>{add}{picker}</div>
  );
}
/** Pages gathered in an order: a song's motifs, a handbook's contents. */
export function Pages({ slot, words, types, icon }: { slot: Slot; words: Words; /** Only pages of these types, by key */ types?: string[]; icon: string }) {
  const { root, s } = useWork(), { key, lookOf } = useWorld(), { list, order, nudge, addPage, save, remove } = usePicks(root.id, slot), [open, setOpen] = useState(false), drag = useSort(`pick-${slot}`, { drop: (h, o, w) => order(reorder(list.map((x) => x.id), h, o, w)) }), ids = types?.flatMap((k) => key(k)?.id ?? []);
  const picker = <PagePicker open={open} onOpenChange={setOpen} title={words.add} filters={ids ? { type: ids } : {}} createAs={ids} exclude={[root.id, ...list.map((p) => p.targetId)]} onPick={(e) => addPage(e.id)} />, add = <Button data-edits look={list.length ? "secondary" : "primary"} onClick={() => setOpen(true)}><PlusIcon aria-hidden className="size-4" />{words.add}</Button>;
  if (!list.length) return <><EmptyState icon={icon} title={words.title} action={add}>{words.empty}</EmptyState>{picker}</>;
  return (
    <><ol className="mb-4 grid grid-cols-1 gap-2">{list.map((p, i) => { const page = s.pages.find((x) => x.id === p.targetId), name = page?.title ?? "This page"; return (
      <li key={p.id} {...drag.row(p.id)} data-accent={page ? lookOf(page).accent : undefined} className="sortable relative flex cursor-grab items-start gap-3 rounded-card border bg-panel px-4 py-3 shadow-lit">
        <span className="w-6 shrink-0 pt-1 text-right text-ui-sm tabular-nums text-faint">{i + 1}</span>
        <div className="min-w-0 grow">{page ? <EntryLink entry={page} /> : "A page being added"}{page?.summary && <p className="truncate text-ui-sm text-muted">{page.summary}</p>}<div><Later lines label={words.note} value={p.note} onSave={(note) => save(p, { note })} className="text-ui-sm" /></div></div>
        <span className="flex shrink-0"><IconButton label={`Move ${name} up`} disabled={!i} onClick={() => nudge(p, -1)}><ArrowUpIcon /></IconButton><IconButton label={`Move ${name} down`} disabled={i === list.length - 1} onClick={() => nudge(p, 1)}><ArrowDownIcon /></IconButton><IconButton label={`Take out ${name}`} onClick={() => remove(p, name)}><XIcon /></IconButton></span>
      </li>); })}</ol><div>{add}</div>{picker}</>
  );
}
