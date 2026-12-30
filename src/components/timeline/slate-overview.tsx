"use client";

import { ImageIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/inputs";
import { Select } from "@/components/ui/pickers";
import type { Brief } from "@/components/world/context";
import { WhenInput } from "@/components/world/date-input";
import { EntryLink } from "@/components/world/entry-link";
import type { StoryData } from "@/server/world/stories";
import type { SlatePiece } from "./slate-card";

export type Change = Partial<Pick<SlatePiece, "release" | "phaseId" | "stage" | "headliner" | "imageId">>;
const NONE = "none";
const People = ({ label, ids, all }: { label: string; ids: string[]; all: Map<string, Brief> }) => { const list = ids.flatMap((id) => all.get(id) ?? []); return list.length ? <div><h3 className="text-ui-xs text-muted">{label}</h3><ul className="flex flex-wrap gap-x-4 gap-y-1">{list.slice(0, 8).map((e) => <li key={e.id} className="max-w-full"><EntryLink entry={e} /></li>)}{list.length > 8 && <li className="text-muted">and {list.length - 8} more</li>}</ul></div> : null; };

/** The quick look at a piece, and every edit the slate allows, for the keyboard too. */
export function SlateOverview({ piece: p, data, people, onChange, onPicture }: { piece: SlatePiece; data: StoryData; people: Map<string, Brief>; onChange: (c: Change) => void; onPicture: () => void }) {
  return (
    <div className="grid gap-4 text-ui-sm">
      <div><h2 className="font-reading text-title-sm font-semibold">{p.title || "Untitled"}</h2><p className="text-muted">{[p.kicker, p.medium, p.words ? `${p.words.toLocaleString("en")} words` : ""].filter(Boolean).join(", ")}</p></div>
      {(p.logline || p.summary) && <p className="font-reading">{p.logline || p.summary}</p>}
      <People label="Cast" ids={p.cast} all={people} /><People label="Set in" ids={p.settings} all={people} />
      <div className="grid gap-3 border-t pt-4">
        <div><h3 className="mb-1 text-ui-xs text-muted">Release</h3><WhenInput quiet label="Release" value={p.release} onChange={(release) => onChange({ release })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><h3 className="mb-1 text-ui-xs text-muted">Phase</h3><Select aria-label="Phase" value={p.phaseId ?? NONE} onValueChange={(v) => onChange({ phaseId: v === NONE ? null : v })} options={[{ value: NONE, label: "None" }, ...data.phases.map((x) => ({ value: x.id, label: x.title || "Untitled" }))]} /></div>
          <div><h3 className="mb-1 text-ui-xs text-muted">Stage</h3><Select aria-label="Stage" value={p.stage || NONE} onValueChange={(v) => onChange({ stage: v === NONE ? "" : v })} options={[{ value: NONE, label: "Not set" }, ...[...new Set([...data.stages, ...(p.stage ? [p.stage] : [])])].map((x) => ({ value: x, label: x }))]} /></div>
        </div>
        <Checkbox label="Headliner" checked={p.headliner} onCheckedChange={(on) => onChange({ headliner: on === true })} />
      </div>
      <div className="flex flex-wrap gap-2"><Button asChild look="primary" size="sm"><Link href={`/e/${p.id}`}>Open page</Link></Button><Button size="sm" onClick={onPicture}><ImageIcon aria-hidden className="size-4" />{p.imageId ? "Change picture" : "Set a picture"}</Button>{p.imageId && <Button size="sm" look="quiet" onClick={() => onChange({ imageId: null })}>Remove picture</Button>}</div>
    </div>
  );
}
