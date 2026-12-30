"use client";

import { DotsThreeIcon, ImageIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, type ReactNode } from "react";
import { Fields, type Linked } from "@/components/entry/fields";
import { FlagDialog } from "@/components/entry/flags";
import { QuietText } from "@/components/entry/quiet";
import { TimesCard } from "@/components/entry/times";
import { BeatTag } from "@/components/story/beats";
import { Button, IconButton } from "@/components/ui/button";
import { Menu } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { MediaPicker } from "@/components/world/media-picker";
import { flagSpot } from "@/server/actions/entries";
import type { WorkPart } from "@/server/world/work";
import { AddBeat } from "./beats";
import { nounOf, useFacts, usePartMenu, useWork } from "./context";

export function PartTitle({ part, className }: { part: WorkPart; className?: string }) {
  const { store } = useWork(), { typeOf } = useWorld(), noun = nounOf(typeOf(part.typeId));
  return <QuietText aria-label={`Name of this ${noun}`} placeholder={`Untitled ${noun}`} maxLength={500} value={part.title} onChange={(e) => store.save(part.id, { title: e.target.value })} className={className ?? "font-reading text-title-sm font-semibold"} />;
}
export const PartMenu = ({ part, className }: { part: WorkPart; className?: string }) => { const { menu } = usePartMenu(), { title } = useFacts(); return <Menu align="end" trigger={<IconButton data-edits label={`More for ${title(part)}`} className={className}><DotsThreeIcon weight="bold" /></IconButton>} list={menu(part)} />; };

export function PartPicture({ part, className, add = "Add a picture" }: { part: WorkPart; className?: string; add?: string }) {
  const { store } = useWork(), { title } = useFacts(), [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      {part.imageId && <Picture id={part.imageId} alt={title(part)} className={className ?? "w-full rounded-card border"} />}
      <div className="flex gap-2"><Button size="sm" look="quiet" onClick={() => setOpen(true)}><ImageIcon aria-hidden className="size-4" />{part.imageId ? "Change the picture" : add}</Button>{part.imageId && <Button size="sm" look="quiet" onClick={() => store.save(part.id, { imageId: null })}>Remove</Button>}</div>
      <MediaPicker open={open} onOpenChange={setOpen} kind="image" onPick={([id]) => store.save(part.id, { imageId: id })} />
    </div>
  );
}

/** A part's facts, as the same card a page has. */
export function PartFacts({ part, hide }: { part: WorkPart; hide?: string[] }) {
  const { store, s } = useWork(), { typeOf } = useWorld(), type = typeOf(part.typeId), [flagging, setFlagging] = useState<{ id: string; label: string } | null>(null);
  const linked = Object.fromEntries(Object.entries(part.links).map(([f, ids]) => [f, ids.flatMap((id): Linked[] => { const p = s.pages.find((x) => x.id === id); return p ? [{ id, title: p.title, brief: p.typeId ? p : undefined }] : []; })]));
  if (!type) return null;
  return (
    <>
      <Fields type={type} self={part.id} hide={hide} values={part.fields} linked={linked} flagged={new Set()} onFlag={(f) => setFlagging(f)}
        onValue={(f, v) => store.save(part.id, { fields: { [f]: v } })} onLinks={(f, v) => store.save(part.id, {}, { [f]: v.map((l) => l.id) }, v)} />
      {flagging && <FlagDialog about={flagging.label} onClose={() => setFlagging(null)} onSave={async (kind, note) => { await flagSpot({ entryId: part.id, kind, note, place: "field", fieldId: flagging.id }); void store.reload(); }} />}
    </>
  );
}
export function PartBeats({ part }: { part: WorkPart }) {
  const { s } = useWork(), mine = s.beats.filter((b) => b.partId === part.id);
  return (
    <section aria-label="Threads and secrets" className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit">
      <h2 className="mb-2 text-muted">Threads and secrets</h2>
      {mine.length > 0 && <ul className="mb-2 grid gap-2">{mine.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-2"><BeatTag kind={b.kind} /><EntryLink entry={b.source} />{b.note && <span className="w-full text-muted">{b.note}</span>}</li>)}</ul>}
      <AddBeat part={part} />
    </section>
  );
}
/** Everything about a part besides its text. */
export function PartCard({ part, times, beats, picture, summary = "What happens", hide, children }: { part: WorkPart; times?: boolean; beats?: boolean; picture?: boolean; summary?: string | null; hide?: string[]; children?: ReactNode }) {
  const { store } = useWork();
  return (
    <div className="grid content-start gap-4">
      {summary !== null && <div className="rounded-card border bg-panel px-4 py-3 shadow-lit"><QuietText lines aria-label={summary} placeholder={summary} maxLength={4000} value={part.summary} onChange={(e) => store.save(part.id, { summary: e.target.value })} className="font-reading text-ui" /></div>}
      {picture && <PartPicture part={part} />}
      {children}
      <PartFacts part={part} hide={hide} />
      {beats && <PartBeats part={part} />}
      {times && <TimesCard value={part.times} typeKey={part.key ?? undefined} onChange={(t) => store.save(part.id, { times: t })} />}
    </div>
  );
}
