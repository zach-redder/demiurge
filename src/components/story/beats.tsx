"use client";

import { PencilSimpleIcon, PlusIcon, TrashIcon, WarningIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cx, type Accent } from "@/components/ui/cx";
import { Field, Input, RadioGroup, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { PagePicker } from "@/components/world/page-picker";
import { messageOf } from "@/lib/api";
import { compareWhen, formatWhen } from "@/lib/release";
import { beatKinds, revealBeats, threadBeats, type BeatKind } from "@/lib/story";
import { bringBackBeat, createBeat, deleteBeat, updateBeat } from "@/server/actions/stories";
import type { StoryView } from "@/server/world/story-view";

type View = Extract<StoryView, { kind: "beats" }>;
type Row = View["beats"][number];
export const beatAccent: Record<BeatKind, Accent> = { setup: "violet", development: "pale", payoff: "brass", hint: "violet", reveal: "ember" };
export const BeatTag = ({ kind }: { kind: BeatKind }) => <span data-accent={beatAccent[kind]} className="inline-flex h-6 items-center rounded-full border border-accent-line bg-accent-soft px-2 text-ui-xs text-accent">{beatKinds[kind]}</span>;

function BeatDialog({ sourceId, of, beat, onClose }: { sourceId: string; of: View["of"]; beat: Row | null; onClose: () => void }) {
  const { key } = useWorld(), kinds = of === "thread" ? threadBeats : revealBeats, options = Object.entries(kinds).map(([value, label]) => ({ value, label }));
  const [piece, setPiece] = useState<{ id: string; title: string } | null>(beat?.piece ?? null), [kind, setKind] = useState<BeatKind>(beat?.kind ?? (of === "thread" ? "setup" : "hint")), [spot, setSpot] = useState(beat?.spot ?? ""), [note, setNote] = useState(beat?.note ?? "");
  const [picking, setPicking] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false), type = key("piece")?.id;
  const save = async () => {
    if (!piece) return;
    setBusy(true);
    try { const input = { pieceId: piece.id, kind, spot: spot.trim(), note: note.trim() }; if (beat) await updateBeat(beat.id, input); else await createBeat(sourceId, input); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  };
  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={beat ? "Edit beat" : of === "thread" ? "Add a beat" : "Add a hint or the reveal"}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <RadioGroup label="What happens" value={kind} onValueChange={(v) => setKind(v as BeatKind)} options={options} className="flex flex-wrap gap-x-6" />
          <Field label="Piece" error={error || undefined}>{(c) => <Button {...c} onClick={() => setPicking(true)}>{piece?.title ?? "Choose a piece"}</Button>}</Field>
          <Field label="Where in it" help="A chapter, a scene, a page">{(c) => <Input {...c} maxLength={300} value={spot} onChange={(e) => setSpot(e.target.value)} />}</Field>
          <Field label="What the audience sees">{(c) => <Textarea {...c} rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          <Button type="submit" look="primary" loading={busy} disabled={!piece} className="justify-self-end">{beat ? "Save beat" : "Add beat"}</Button>
        </form>
      </Dialog>
      <PagePicker open={picking} onOpenChange={setPicking} title="Piece" filters={type ? { type: [type] } : {}} createAs={type ? [type] : undefined} onPick={setPiece} />
    </>
  );
}

/** A thread or a secret, beat by beat, in the order it's released or the order it happens. */
export function Beats({ id, view }: { id: string; view: View }) {
  const toast = useToast(), [order, setOrder] = useState<"release" | "story">("release"), [editing, setEditing] = useState<Row | "new" | null>(null);
  const beats = [...view.beats].sort((a, b) => {
    if (order === "story") return (a.piece.storyAt ?? Infinity) - (b.piece.storyAt ?? Infinity) || a.position - b.position;
    return a.piece.release && b.piece.release ? compareWhen(a.piece.release, b.piece.release) || a.position - b.position : a.piece.release ? -1 : b.piece.release ? 1 : a.position - b.position;
  });
  const remove = (b: Row) => void deleteBeat(b.id).then(() => toast({ title: "Beat removed", action: { label: "Undo", onClick: () => void bringBackBeat(b.id) } }), (e) => toast({ title: "The beat wasn’t removed", description: messageOf(e), error: true }));
  return (
    <section aria-labelledby="beats" className="mb-12">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="beats" className="grow font-display text-section font-semibold">{view.of === "thread" ? "Beats" : "Hints and reveal"}</h2>
        {beats.length > 1 && <RadioGroup label="Order" value={order} onValueChange={(v) => setOrder(v as typeof order)} options={[{ value: "release", label: "As released" }, { value: "story", label: "As it happened" }]} className="flex gap-4" />}
        <Button data-edits size="sm" onClick={() => setEditing("new")}><PlusIcon aria-hidden className="size-4" />{view.of === "thread" ? "Add a beat" : "Add a hint"}</Button>
      </div>
      {view.warnings.map((w) => <p key={w.kind} data-accent="ember" className="mb-3 flex items-center gap-2 text-ui-sm text-accent"><WarningIcon aria-hidden className="size-4" />{w.text}</p>)}
      {beats.length ? (
        <ol className="relative border-l pl-6">
          {beats.map((b) => (
            <li key={b.id} data-accent={beatAccent[b.kind]} className="group relative pb-6 last:pb-0">
              <span aria-hidden className="absolute -left-6 top-2 size-2 -translate-x-1/2 rounded-full bg-accent" />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-sm">
                <BeatTag kind={b.kind} /><EntryLink entry={b.piece} />{b.spot && <span className="text-muted">{b.spot}</span>}
                <span className="text-ui-xs text-faint">{b.piece.release ? formatWhen(b.piece.release) : "No release date"}</span>
                <span className={cx("ml-auto flex transition-opacity focus-within:opacity-100 group-hover:opacity-100 md:opacity-0")}><IconButton label={`Edit the ${beatKinds[b.kind].toLowerCase()} in ${b.piece.title}`} onClick={() => setEditing(b)}><PencilSimpleIcon /></IconButton><IconButton label={`Remove the ${beatKinds[b.kind].toLowerCase()} in ${b.piece.title}`} onClick={() => remove(b)}><TrashIcon /></IconButton></span>
              </div>
              {b.note && <p className="mt-1 max-w-measure font-reading text-muted">{b.note}</p>}
            </li>
          ))}
        </ol>
      ) : <p className="max-w-measure text-ui-sm text-muted">{view.of === "thread" ? "Mark where this thread is set up, where it grows and where it pays off." : "Mark each piece that hints at this secret, and the one that gives it away."}</p>}
      {editing && <BeatDialog sourceId={id} of={view.of} beat={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
