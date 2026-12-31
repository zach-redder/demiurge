"use client";

import { CheckCircleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/inputs";
import { Combobox } from "@/components/ui/pickers";
import { useWorld } from "@/components/world/context";
import { relationFor, type Line } from "@/lib/board";
import type { RealLink } from "@/server/world/board";

type End = { /** Null for a note or a picture */ entryId: string | null; name: string };
/** A line that's still a guess: its words, and the one press that makes it true. */
export function IdeaPanel({ line, from, to, fresh, onLabel, onDelete, onReal, onDone }: { line: Line; from: End; to: End; /** Just drawn, so its words come next */ fresh: boolean; onLabel: (label: string) => void; onDelete: () => void; onReal: (relationId: string, backwards: boolean, name: string) => Promise<void>; onDone: () => void }) {
  const { relations } = useWorld(), [picked, setPicked] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const options = relations.filter((r) => r.key !== "mentions").flatMap((r) => [{ value: `${r.id}>`, label: r.name }, ...(r.inverse === r.name ? [] : [{ value: `${r.id}<`, label: r.inverse }])]);
  const guess = relationFor(line.label, relations), chosen = picked ?? (guess ? `${guess.id}${guess.backwards ? "<" : ">"}` : ""), pages = from.entryId && to.entryId && from.entryId !== to.entryId;
  return (
    <section aria-label="Idea for a connection" className="grid gap-4 p-4">
      <Field label={`What might connect ${from.name} and ${to.name}?`}>{(c) => <Input {...c} autoFocus={fresh} maxLength={500} value={line.label} placeholder="A few words" onChange={(e) => onLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDone(); } }} />}</Field>
      {pages ? <div className="flex flex-wrap items-end gap-3"><div className="min-w-0 grow"><Field label={`${from.name} is…`}>{(c) => <Combobox {...c} label="Relation" options={options} value={chosen} onChange={setPicked} placeholder="Choose a relation" empty="No relation has that name. Add one in Settings." />}</Field></div>
        <Button look="primary" loading={busy} disabled={!chosen} onClick={() => { setBusy(true); void onReal(chosen.slice(0, -1), chosen.endsWith("<"), options.find((o) => o.value === chosen)?.label ?? "").finally(() => setBusy(false)); }}><CheckCircleIcon aria-hidden className="size-icon" />Make it real</Button></div>
        : <p className="text-ui-sm text-muted">Only two different pages can be connected for real. A note can become a page first.</p>}
      <Button size="sm" look="quiet" className="justify-self-start" onClick={onDelete}><TrashIcon aria-hidden className="size-4" />Delete the line</Button>
    </section>
  );
}

/** What the world already knows about two pages. */
export const RealPanel = ({ links, names, onRemove }: { links: RealLink[]; names: (entryId: string) => string; onRemove: (l: RealLink) => void }) => (
  <section aria-label="Connection" className="grid gap-3 p-4">
    <h2 className="text-ui-sm text-muted">True in your world</h2>
    <ul className="grid gap-3">{links.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 text-ui"><span><Link href={`/e/${l.from}`} className="underline decoration-line underline-offset-4 hover:decoration-brass">{names(l.from)}</Link> <span className="text-brass">{l.name}</span> <Link href={`/e/${l.to}`} className="underline decoration-line underline-offset-4 hover:decoration-brass">{names(l.to)}</Link></span>
      {l.manual ? <Button size="sm" look="quiet" onClick={() => onRemove(l)}>Remove the connection</Button> : <span className="text-ui-xs text-muted">Set on their pages</span>}</li>)}</ul>
  </section>
);
