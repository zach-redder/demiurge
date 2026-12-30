"use client";

import { EyeClosedIcon, EyeIcon, EyeSlashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { EntryLink } from "@/components/world/entry-link";
import { formatWhen } from "@/lib/release";
import { inReleaseOrder } from "@/lib/slate";
import { knowledgeOf, type Knowledge } from "@/lib/threads";
import type { Piece, StoryData } from "@/server/world/stories";

const columns: { state: Knowledge; title: string; none: string; Mark: typeof EyeIcon }[] = [
  { state: "revealed", title: "They know", none: "Nothing has been revealed yet.", Mark: EyeIcon },
  { state: "hinted", title: "They may suspect", none: "No open hints.", Mark: EyeClosedIcon },
  { state: "hidden", title: "Still hidden", none: "No secrets left.", Mark: EyeSlashIcon },
];
/** Stand at any release and see what someone who has followed along would know. */
export function Audience({ pieces, reveals }: { pieces: Piece[]; reveals: StoryData["reveals"] }) {
  const order = inReleaseOrder(pieces.filter((p) => p.canon !== "Retired")), [at, setAt] = useState(order.length), out = order.slice(0, at), ids = new Set(out.map((p) => p.id)), last = out.at(-1), byId = new Map(pieces.map((p) => [p.id, p]));
  const secrets = reveals.filter((r) => r.canon !== "Retired").map((r) => ({ ...r, ...knowledgeOf(r.beats, ids) }));
  if (!secrets.length) return <p className="max-w-measure font-reading text-prose text-muted">Add a page of the type Reveal for each secret, then mark which pieces hint at it and which one gives it away.</p>;
  return (
    <div className="grid gap-8">
      <div className="max-w-split">
        <label htmlFor="until" className="font-reading text-prose">{last ? <>After <strong className="font-semibold">{last.title}</strong>, {formatWhen(last.release)}</> : "Before anything is out"}</label>
        <input id="until" type="range" min={0} max={order.length} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-valuetext={last ? `After ${last.title}` : "Before anything is out"} className="mt-3 h-touch w-full accent-brass" />
        <p className="text-ui-xs text-muted">{at} of {order.length} releases out</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        {columns.map(({ state, title, none, Mark }) => {
          const mine = secrets.filter((s) => s.state === state);
          return (
            <section key={state} className="rounded-card border bg-panel p-4 shadow-lit">
              <h2 className="flex items-center gap-2 font-display text-section font-semibold"><Mark aria-hidden className="size-icon text-brass" />{title}<span className="ml-auto font-ui text-ui-sm font-regular text-muted">{mine.length}</span></h2>
              {mine.length ? <ul className="mt-4 grid gap-4 text-ui-sm">{mine.map((s) => { const by = s.beats.find((b) => b.kind === "reveal" && ids.has(b.pieceId)), later = s.beats.find((b) => b.kind === "reveal" && !ids.has(b.pieceId)), p = byId.get((by ?? later)?.pieceId ?? ""); return (
                <li key={s.id}><EntryLink entry={s} /><p className="mt-1 text-ui-xs text-muted">{state === "revealed" ? `Revealed in ${p?.title}` : [s.hints ? `${s.hints} ${s.hints === 1 ? "hint" : "hints"} so far` : "", p ? `comes out in ${p.title}` : "no reveal planned"].filter(Boolean).join(", ")}</p></li>
              ); })}</ul> : <p className="mt-4 text-ui-sm text-muted">{none}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
