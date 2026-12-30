"use client";

import Link from "next/link";
import { useState } from "react";
import { RadioGroup } from "@/components/ui/inputs";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { formatWhen } from "@/lib/release";
import type { StoryView } from "@/server/world/story-view";
import { BeatTag } from "./beats";

/** The pieces of a series, phase or convergence. */
export function PieceList({ view }: { view: Extract<StoryView, { kind: "pieces" }> }) {
  const [order, setOrder] = useState<"release" | "story">("release"), rank = new Map(view.story.map((id, i) => [id, i]));
  const list = order === "release" ? view.pieces : [...view.pieces].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0);
  return (
    <section aria-labelledby="pieces" className="mb-12">
      <div className="mb-4 flex flex-wrap items-center gap-3"><h2 id="pieces" className="grow font-display text-section font-semibold">Pieces</h2>
        {list.length > 1 && <RadioGroup label="Order" value={order} onValueChange={(v) => setOrder(v as typeof order)} options={[{ value: "release", label: "As released" }, { value: "story", label: "As it happened" }]} className="flex gap-4" />}</div>
      {list.length ? <ol className="rounded-card border bg-panel shadow-lit">
        {list.map((p, i) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-3 text-ui-sm last:border-b-0"><span className="w-6 text-faint">{i + 1}</span><span className="min-w-0 grow"><EntryLink entry={p} /></span><span className="text-muted">{p.medium}</span><span className="text-muted">{p.release ? formatWhen(p.release) : "No date"}</span></li>)}
      </ol> : <p className="text-ui-sm text-muted">No pieces yet. Choose this page as a fact on a piece, or drag one onto the <Link href="/timeline" className="text-brass underline underline-offset-4">release slate</Link>.</p>}
    </section>
  );
}

/** Where a piece sits in both orders, how old everyone is, and which threads run through it. */
export function PiecePlace({ view, release }: { view: Extract<StoryView, { kind: "piece" }>; release: string | null }) {
  const { calendar } = useWorld();
  const words = [release && view.year ? `released in year ${view.year}, ${formatWhen(release)}` : "", view.era ? `set in ${view.era}` : "", view.after ? `after ${view.after}` : ""].filter(Boolean).join(", ");
  return (
    <div className="grid gap-8">
      <p className="text-ui-sm text-muted">{words ? `${words[0].toUpperCase()}${words.slice(1)}.` : `Give it a release date${calendar.eras.length ? " or a place in your calendar" : ""}, and it appears on the timeline.`}</p>
      {view.beats.length > 0 && <section aria-labelledby="threads"><h2 id="threads" className="mb-3 font-display text-section font-semibold">Threads and secrets</h2><ul className="grid gap-3">{view.beats.map((b) => <li key={b.id} className="text-ui-sm"><span className="flex flex-wrap items-center gap-3"><BeatTag kind={b.kind} /><EntryLink entry={b.source} />{b.spot && <span className="text-muted">{b.spot}</span>}</span>{b.note && <p className="mt-1 max-w-measure font-reading text-muted">{b.note}</p>}</li>)}</ul></section>}
      {view.cast.length > 0 && <section aria-labelledby="ages"><h2 id="ages" className="mb-3 font-display text-section font-semibold">Ages in this story</h2><ul className="flex flex-wrap gap-x-6 gap-y-2 text-ui-sm">{view.cast.map((p) => <li key={p.id} className="flex items-center gap-2"><EntryLink entry={p} /><span className="text-muted">{p.age}</span></li>)}</ul></section>}
    </div>
  );
}
