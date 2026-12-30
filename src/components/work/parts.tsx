"use client";

import { ArrowDownIcon, ArrowUpIcon, FlagIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, type ReactNode } from "react";
import { FieldValue, type Value } from "@/components/entry/fields";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { useWorld } from "@/components/world/context";
import { childrenOf } from "@/lib/work-state";
import type { WorkPart } from "@/server/world/work";
import { nounOf, useFacts, usePartMenu, useWork } from "./context";
import { Desk } from "./desk";
import { PartCard, PartMenu, PartPicture, PartTitle } from "./part-card";
import { PartNotice, PartText } from "./part-text";
import { useSort } from "./sort";

/** Everything of one kind in the piece, in its order, and ways to add and move them. */
export function useList(type: string) {
  const { store, s, root, part, go } = useWork(), { types } = useWorld(), look = types.find((t) => t.key === type), list = childrenOf(s, root.id, type);
  const sort = (name: string, across = false) => ({ across, drop: (held: string, over: string, where: string) => { const beside = childrenOf(s, root.id).filter((p) => p.id !== held); store.do({ op: "part.move", id: held, parentId: root.id, index: beside.findIndex((p) => p.id === over) + (where === "after" ? 1 : 0) }); }, name });
  return { list, look, noun: nounOf(look), now: list.find((p) => p.id === part) ?? list[0], add: (more?: Parameters<typeof store.add>[2]) => { const id = store.add(type, root.id, more); go({ part: id }); return id; }, sort };
}
export const AddPart = ({ noun, onAdd, look }: { noun: string; onAdd: () => void; look?: "primary" }) => <Button data-edits size={look ? "md" : "sm"} look={look ?? "quiet"} onClick={onAdd}><PlusIcon aria-hidden className="size-4" />Add {/^[aeiou]/.test(noun) ? "an" : "a"} {noun}</Button>;

/** A list on one side, and the chosen one in full. For mechanics, quests, playtests, clues and the like. */
export function Parts({ type, empty, text, picture, summary, above, rowNote, beside }: { type: string; empty: string; /** Prompt for its own page of text */ text?: string; picture?: boolean; summary?: string | null; above?: (p: WorkPart) => ReactNode; rowNote?: (p: WorkPart) => ReactNode; beside?: (p: WorkPart) => ReactNode }) {
  const { go } = useWork(), { title } = useFacts(), { keys } = usePartMenu(), { list, look, noun, now, add, sort } = useList(type), o = sort(type), drag = useSort(type, o);
  if (!now) return <EmptyState icon={look?.icon ?? "stack"} title={`No ${(look?.plural || `${noun}s`).toLowerCase()} yet`} action={<AddPart noun={noun} look="primary" onAdd={() => add()} />}>{empty}</EmptyState>;
  return (
    <Desk leftName={look?.plural || `${noun}s`} rightName="Facts" right={<div className="grid gap-4">{beside?.(now)}<PartCard part={now} summary={null} picture={picture} /></div>} left={(close) => (
      <nav aria-label={look?.plural || `${noun}s`} className="grid content-start gap-2">
        <ol>{list.map((p) => (
          <li key={p.id} {...drag.row(p.id)} onKeyDown={keys(p)} className={cx("sortable group relative flex items-center rounded-control pr-1 transition-colors hover:bg-raised", p === now && "bg-raised")}>
            <button type="button" aria-current={p === now || undefined} onClick={() => { go({ part: p.id }); close(); }} className="flex min-h-control min-w-0 grow items-center gap-3 rounded-control px-2 py-1 text-left text-ui-sm max-md:min-h-touch">
              {picture && (p.imageId ? <Picture id={p.imageId} alt="" className="size-8 shrink-0 rounded-control object-cover" /> : <span className="size-8 shrink-0 rounded-control border border-dashed" />)}
              <span className="min-w-0 grow"><span className={cx("block truncate", !p.title && "text-faint")}>{title(p)}</span>{rowNote && <span className="block truncate text-ui-xs text-muted">{rowNote(p)}</span>}</span>
              {p.flags > 0 && <span data-accent="ember" className="text-accent"><FlagIcon weight="fill" aria-label="Flagged" className="size-3" /></span>}
            </button>
            <PartMenu part={p} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100" />
          </li>
        ))}</ol>
        <div><AddPart noun={noun} onAdd={() => add()} /></div>
      </nav>
    )}>
      <PartNotice id={now.id} />
      <header className="mb-4 flex items-start gap-3"><div className="min-w-0 grow"><PartTitle part={now} />{summary !== null && <PartSummary part={now} label={summary ?? "In a sentence or two"} />}</div><PartMenu part={now} /></header>
      {above?.(now)}
      {text && <PartText key={now.id} id={now.id} label={`Text of ${title(now)}`} placeholder={text} className="max-w-measure" />}
    </Desk>
  );
}
function PartSummary({ part, label }: { part: WorkPart; label: string }) {
  const { store } = useWork();
  return <textarea rows={1} aria-label={label} placeholder={label} maxLength={4000} value={part.summary} onChange={(e) => store.save(part.id, { summary: e.target.value })} className="field-sizing-content -mx-2 mt-1 block w-full max-w-measure resize-none rounded-control border border-transparent bg-transparent px-2 font-reading text-prose text-muted transition-colors placeholder:text-faint hover:border-line focus:border-control" />;
}

/** The same parts as rows, each fact editable where it stands. */
export function PartTable({ type, columns, empty, open, order, foot }: { type: string; columns: string[]; empty: string; /** The view that shows one in full */ open: string; order?: ReactNode; foot?: (list: WorkPart[]) => ReactNode }) {
  const { store, go } = useWork(), { title } = useFacts(), { list, look, noun, add } = useList(type), { remove, keys } = usePartMenu(), fields = columns.flatMap((c) => look?.fields.find((f) => f.key === c) ?? []);
  const [by, setBy] = useState<{ id: string; down: boolean } | null>(null);
  if (!list.length) return <EmptyState icon={look?.icon ?? "stack"} title={`No ${(look?.plural || `${noun}s`).toLowerCase()} yet`} action={<AddPart noun={noun} look="primary" onAdd={() => add()} />}>{empty}</EmptyState>;
  const val = (p: WorkPart, id: string) => (id === "title" ? p.title : (p.fields[id] as string | number | undefined) ?? ""), sign = by?.down ? -1 : 1;
  const rows = by ? [...list].sort((a, b) => { const x = val(a, by.id), y = val(b, by.id); return x === y ? 0 : x === "" ? 1 : y === "" ? -1 : sign * String(x).localeCompare(String(y), undefined, { numeric: true }); }) : list;
  const head = (id: string, label: string) => <th key={id} scope="col" aria-sort={by?.id === id ? (by.down ? "descending" : "ascending") : undefined} className="px-4 py-2 text-left font-medium"><button type="button" onClick={() => setBy((b) => (b?.id !== id ? { id, down: false } : b.down ? null : { id, down: true }))} className="flex items-center gap-1 rounded-control transition-colors hover:text-text">{label}{by?.id === id && (by.down ? <ArrowDownIcon aria-hidden className="size-3" /> : <ArrowUpIcon aria-hidden className="size-3" />)}</button></th>;
  return (
    <div className="grid grid-cols-1 gap-4">
      {order}
      <div tabIndex={0} role="region" aria-label={look?.plural || `${noun}s`} className="relative overflow-x-auto">
        <table className="w-full text-ui-sm"><thead className="border-b text-ui-xs text-muted"><tr><th scope="col" className="w-12 px-2 text-left font-medium">No.</th>{head("title", "Name")}{fields.map((f) => head(f.id, f.label))}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id} onKeyDown={keys(p)} className="group border-b align-top">
              <td className="px-2 py-3 tabular-nums text-faint">{list.indexOf(p) + 1}</td>
              <td className="min-w-menu px-4 py-2"><PartTitle part={p} className="text-ui-sm font-medium" /></td>
              {fields.map((f) => <td key={f.id} className={cx("py-2 pl-4", f.kind === "choice" ? "pr-1" : "pr-4", f.kind === "long" ? "min-w-list" : f.kind === "number" ? "min-w-24" : "min-w-lane")}><FieldValue field={f} value={p.fields[f.id] as Value | undefined} onChange={(v) => store.save(p.id, { fields: { [f.id]: v } })} /></td>)}
              <td className="whitespace-nowrap px-2 py-2 text-right"><Button size="sm" look="quiet" aria-label={`Open ${title(p)}`} onClick={() => go({ view: open, part: p.id })}>Open</Button><Button size="sm" look="quiet" aria-label={`Remove ${title(p)}`} onClick={() => remove(p)}>Remove</Button></td>
            </tr>
          ))}</tbody></table>
      </div>
      {foot?.(list)}
      <div><AddPart noun={noun} onAdd={() => add()} /></div>
    </div>
  );
}

/** Cards in columns by one of their facts, such as a beat sheet by act. */
export function Lanes({ type, by, empty, summary }: { type: string; by: string; empty: string; summary: string }) {
  const { store, s, root } = useWork(), { value, set } = useFacts(), { list, look, noun, add } = useList(type), { keys } = usePartMenu(), field = look?.fields.find((f) => f.key === by), names = [...new Set([...(field?.options.choices ?? []), ...list.flatMap((p) => { const v = value(p, by); return v ? [String(v)] : []; })])], loose = list.filter((p) => !value(p, by));
  const put = (held: string, lane: string | null, over?: string, where?: string) => {
    const p = list.find((x) => x.id === held); if (!p) return;
    if ((value(p, by) ?? null) !== lane) set(p, by, lane);
    if (over) { const beside = childrenOf(s, root.id).filter((x) => x.id !== held); store.do({ op: "part.move", id: held, parentId: root.id, index: beside.findIndex((x) => x.id === over) + (where === "after" ? 1 : 0) }); }
  };
  const drag = useSort(type, { accepts: (_, over) => (over.startsWith("lane:") ? ["inside"] : ["before", "after"]), drop: (held, over, where) => { if (over.startsWith("lane:")) return put(held, over.slice(5) || null); const o = list.find((x) => x.id === over); if (o) put(held, (value(o, by) as string | undefined) ?? null, over, where); } });
  const lane = (name: string | null, cards: WorkPart[]) => (
    <li key={name ?? ""} className="w-list shrink-0 self-start">
      <h2 className="mb-2 flex h-8 items-center gap-2 text-ui font-semibold">{name ?? <span className="text-muted">No {field?.label.toLowerCase()} yet</span>}<span className="text-ui-xs font-normal tabular-nums text-faint">{cards.length}</span></h2>
      <ol className="grid gap-2">{cards.map((p) => (
        <li key={p.id} {...drag.row(p.id)} onKeyDown={keys(p)} className="sortable relative cursor-grab rounded-card border bg-panel p-3 shadow-lit">
          <div className="flex items-start gap-1"><div className="min-w-0 grow"><PartTitle part={p} className="text-ui-sm font-medium" /></div><PartMenu part={p} className="-mr-2 -mt-2" /></div>
          <div><textarea rows={1} aria-label={summary} placeholder={summary} maxLength={4000} value={p.summary} onChange={(e) => store.save(p.id, { summary: e.target.value })} className="field-sizing-content -mx-2 block w-full resize-none rounded-control border border-transparent bg-transparent px-2 text-ui-sm text-muted transition-colors placeholder:text-faint hover:border-line focus:border-control" /></div>
          {field && <div className="mt-2"><FieldValue field={field} value={p.fields[field.id] as Value | undefined} onChange={(v) => set(p, by, v)} /></div>}
        </li>
      ))}</ol>
      <div {...drag.into(`lane:${name ?? ""}`)} className="sortable relative mt-2 rounded-control"><AddPart noun={noun} onAdd={() => add(name && field ? { fields: { [field.id]: name } } : undefined)} /></div>
    </li>
  );
  return <>{!list.length && <p className="mb-6 max-w-measure text-ui-sm text-muted">{empty}</p>}<ol tabIndex={0} aria-label={look?.plural || `${noun}s`} className="flex gap-6 overflow-x-auto pb-8">{names.map((n) => lane(n, list.filter((p) => value(p, by) === n)))}{(loose.length > 0 || !names.length) && lane(null, loose)}</ol></>;
}

/** Shots as frames in order, the way they'll be seen. */
export function Storyboard() {
  const { go } = useWork(), { title, text } = useFacts(), { keys } = usePartMenu(), { list, noun, add, sort } = useList("shot"), drag = useSort("storyboard", sort("shot", true));
  if (!list.length) return <EmptyState icon="camera" title="No frames yet" action={<AddPart noun={noun} look="primary" onAdd={() => add()} />}>Each shot gets a frame. Add a drawing, a photo or a picture made elsewhere, in the order they’ll be seen.</EmptyState>;
  return (
    <>
      <ol className="mb-4 grid gap-6 @palette:grid-cols-2 @split:grid-cols-3">{list.map((p, i) => (
        <li key={p.id} {...drag.row(p.id)} onKeyDown={keys(p)} className="sortable sort-across relative grid content-start gap-2">
          {p.imageId ? <Picture id={p.imageId} alt={title(p)} className="aspect-16/9 w-full rounded-card border object-cover" /> : <div className="grid aspect-16/9 place-items-center rounded-card border border-dashed font-reading text-title text-faint">{i + 1}</div>}
          <div className="flex items-start gap-2 text-ui-sm"><span className="pt-1 tabular-nums text-faint">{i + 1}</span><div className="min-w-0 grow"><PartTitle part={p} className="text-ui-sm font-medium" /><p className="text-ui-xs text-muted">{[text(p, "scene"), text(p, "size"), text(p, "move"), text(p, "seconds") && `${text(p, "seconds")} s`].filter(Boolean).join(", ") || " "}</p></div><PartMenu part={p} /></div>
          <div className="flex flex-wrap items-center gap-1"><PartPicture part={{ ...p }} className="hidden" add="Add a frame" /><Button size="sm" look="quiet" onClick={() => go({ view: "shots", part: p.id })}>Details</Button></div>
        </li>
      ))}</ol>
      <AddPart noun={noun} onAdd={() => add()} />
    </>
  );
}
