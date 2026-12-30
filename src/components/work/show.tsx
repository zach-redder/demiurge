"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { BeatTag } from "@/components/story/beats";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/pickers";
import { EntryLink } from "@/components/world/entry-link";
import { childrenOf } from "@/lib/work-state";
import { AddBeat } from "./beats";
import { useFacts, useWork } from "./context";

/** Threads down the side, episodes across the top, and what each does in each. */
export function ArcBoard() {
  const { s, root, go } = useWork(), { title } = useFacts(), seasons = childrenOf(s, root.id, "season"), [chosen, setSeason] = useState<string | null>(null), season = seasons.find((x) => x.id === chosen) ?? seasons[0], loose = childrenOf(s, root.id, "episode"), episodes = season ? childrenOf(s, season.id, "episode") : loose;
  const sources = [...new Map(s.beats.map((b) => [b.source.id, b.source])).values()];
  if (!episodes.length) return <EmptyState icon="film" title="No episodes yet" action={<Button look="primary" onClick={() => go({ view: "episodes" })}>Go to the episodes</Button>}>Once a season has episodes, this shows which threads each one carries.</EmptyState>;
  return (
    <div className="grid gap-4">
      {seasons.length > 1 && <div className="w-menu"><Select aria-label="Season" value={season!.id} onValueChange={setSeason} options={seasons.map((x) => ({ value: x.id, label: title(x) }))} /></div>}
      <div tabIndex={0} role="region" aria-label="Arc board" className="overflow-x-auto"><table className="text-ui-sm">
        <thead><tr><th scope="col" className="sticky left-0 z-10 w-lane bg-canvas p-2 text-left font-medium text-muted">Thread or secret</th>{episodes.map((e, i) => <th key={e.id} scope="col" className="min-w-menu border-b p-2 text-left align-bottom font-medium"><button type="button" onClick={() => go({ view: "episodes", part: e.id })} className="rounded-control text-left transition-colors hover:text-brass"><span className="block text-ui-xs font-normal text-faint">Episode {i + 1}</span>{title(e)}</button></th>)}</tr></thead>
        <tbody>
          {sources.map((t) => <tr key={t.id}><th scope="row" className="sticky left-0 z-10 w-lane bg-canvas p-2 text-left align-top font-normal"><EntryLink entry={t} /></th>{episodes.map((e) => <td key={e.id} className="border-b border-l p-2 align-top"><ul className="grid gap-2">{s.beats.filter((b) => b.partId === e.id && b.source.id === t.id).map((b) => <li key={b.id}><BeatTag kind={b.kind} />{b.note && <p className="mt-1 text-muted">{b.note}</p>}</li>)}</ul><AddBeat part={e} source={t} /></td>)}</tr>)}
          <tr><th scope="row" className="sticky left-0 z-10 bg-canvas p-2 text-left font-normal text-muted">Something new</th>{episodes.map((e) => <td key={e.id} className="border-l p-2"><AddBeat part={e} /></td>)}</tr>
        </tbody></table></div>
      {!sources.length && <p className="flex items-center gap-2 text-ui-sm text-muted"><PlusIcon aria-hidden className="size-4" />Add a thread to any episode and it gets a row of its own.</p>}
    </div>
  );
}
