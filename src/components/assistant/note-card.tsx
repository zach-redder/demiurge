"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { noteKinds, type EditorNote } from "@/lib/editor";
import { useAssistant } from "./context";

const short = (s: string) => (s.length > 160 ? `${s.slice(0, 150).trimEnd()}…` : s);
/** One thing the editor noticed: what, why, what it rests on, and what can be done about it. */
export function NoteCard({ note, onGo, onDone }: { note: EditorNote; onGo?: () => void; onDone?: () => void }) {
  const { desk } = useAssistant(), toast = useToast(), kind = noteKinds[note.kind], cut = note.suggestion === "";
  const apply = () => { if (desk.apply(note)) onDone?.(); else toast({ title: "Change this one by hand", description: "The words have moved on, or a link stands in the middle of them." }); };
  const dismiss = () => { void desk.dismiss(note); onDone?.(); toast({ title: "Dismissed", description: "This won’t be pointed out again.", action: { label: "Undo", onClick: () => void desk.bringBack(note) } }); };
  return (
    <div data-accent={kind.accent} className="grid gap-2 text-ui-sm">
      <p className="flex items-center gap-2 text-ui-xs font-medium text-accent"><span aria-hidden className="size-2 rounded-full bg-accent" />{kind.label}{note.place === "summary" && <span className="font-normal text-muted">in the summary</span>}</p>
      <blockquote className="border-l-2 border-accent-line pl-3 font-reading text-muted">{note.suggestion === null ? short(note.quote) : <><del className="decoration-accent">{short(note.quote)}</del>{!cut && <ins className="mt-1 block text-text no-underline">{short(note.suggestion)}</ins>}</>}</blockquote>
      <p>{note.message}</p>
      {note.sources.length > 0 && <p className="text-ui-xs text-muted">Rests on {note.sources.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/e/${s.id}`} className="text-text underline underline-offset-4">{s.title || "Untitled"}</Link></span>)}</p>}
      <div className="flex flex-wrap gap-2">
        {note.suggestion !== null && <Button size="sm" onClick={apply}>{cut ? "Cut it" : "Apply"}</Button>}
        {onGo && <Button size="sm" look="quiet" onClick={onGo}>Show</Button>}
        <Button size="sm" look="quiet" onClick={dismiss}>Dismiss</Button>
      </div>
    </div>
  );
}
