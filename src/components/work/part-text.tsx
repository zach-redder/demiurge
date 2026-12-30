"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RichText, type Editor } from "@/components/editor/rich-text";
import type { AboutText } from "@/components/assistant/text-notes";
import { FlagDialog } from "@/components/entry/flags";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/content";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { messageOf } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import type { FlagKind } from "@/lib/world";
import type { ScriptMode } from "@/lib/work";
import { clearFlag, flagSpot, restorePages } from "@/server/actions/entries";
import { useWork } from "./context";

type Props = { id: string; label: string; mode?: ScriptMode; placeholder?: string; className?: string; names?: () => string[]; onReady?: (e: Editor | null) => void };

/** Tells the owner when a part can't be saved as it stands, and what to do about it. */
export function PartNotice({ id }: { id: string }) {
  const { store, s } = useWork(), toast = useToast(), status = store.statusOf(id), kept = s.kept[id];
  if (kept) return <div className="mb-6"><Callout accent="brass" icon="clock" title="There’s unsaved work from last time"><p>This computer kept changes from <When date={new Date(kept.at)} />, and this has changed since.</p><div className="mt-3 flex gap-2"><Button size="sm" look="primary" onClick={() => store.bringBack(id)}>Bring them back</Button><Button size="sm" look="quiet" onClick={() => store.discard(id)}>Discard</Button></div></Callout></div>;
  if (status === "conflict") return <div role="alert" className="mb-6"><Callout accent="ember" icon="swap" title="This changed somewhere else"><p>What you typed here isn’t saved yet. Whichever you choose, the other version stays in the history.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" look="primary" onClick={() => void store.keepMine(id)}>Save mine on top</Button><Button size="sm" onClick={() => store.useTheirs(id)}>Use the other version</Button></div></Callout></div>;
  if (status === "gone") return <div role="alert" className="mb-6"><Callout accent="ember" icon="trash" title="This is in the trash"><p>What you typed is kept on this computer. Restore it to save.</p><Button size="sm" look="primary" className="mt-3" onClick={() => void restorePages([id]).then(() => store.keepMine(id), () => toast({ title: "It wasn’t restored", description: "It may have been deleted for good.", error: true }))}>Restore</Button></Callout></div>;
  if (status === "refused") return <div role="alert" className="mb-6"><Callout accent="ember" icon="shield" title="The last change wasn’t accepted"><p>It’s kept on this computer. Undo your last change, or copy your text somewhere safe and reload.</p></Callout></div>;
  return null;
}

/** The text of one part, read when it's first shown and saved as it's written. */
export function PartText(p: Props) {
  const { s } = useWork();
  return <Loaded key={`${p.id} ${s.rounds[p.id] ?? 0}`} {...p} />;
}
function Loaded({ id, label, mode = "prose", placeholder, className, names, onReady }: Props) {
  const { store, s } = useWork(), toast = useToast(), editor = useRef<Editor | null>(null);
  const [text, setText] = useState<{ body: Doc | null } | "failed" | null>(() => store.known(id)), [tries, setTries] = useState(0), [flagging, setFlagging] = useState<{ quote: string; apply: (id: string, kind: string) => void } | null>(null);
  useEffect(() => { let on = true; if (text && text !== "failed") return; store.text(id).then((body) => { if (on) setText({ body }); }, () => { if (on) setText("failed"); }); return () => { on = false; }; }, [id, store, text, tries]);
  const ready = useCallback((e: Editor | null) => { if (!e && editor.current) store.keepText(id, editor.current.getJSON() as Doc); editor.current = e; onReady?.(e); }, [id, store, onReady]);
  const unmark = (flagId: string) => { const e = editor.current; if (!e) return; const { tr, doc, schema } = e.state; doc.descendants((n, pos) => { for (const m of n.marks) if (m.type === schema.marks.flag && m.attrs.id === flagId) tr.removeMark(pos, pos + n.nodeSize, m); }); if (tr.docChanged) e.view.dispatch(tr); };
  const part = store.part(id), about: AboutText = { id, title: () => store.part(id)?.title || label, flush: () => store.flush(), summary: { get: () => store.part(id)?.summary ?? "", set: (summary) => store.save(id, { summary }) }, facts: () => ({ empty: [], linked: Object.values(part?.links ?? {}).flat().flatMap((x) => s.pages.find((p) => p.id === x)?.title || []) }) };
  if (text === "failed") return <ErrorState title="This text didn’t load" action={<Button onClick={() => { setText(null); setTries((n) => n + 1); }}>Try again</Button>}>Check your connection. Nothing is lost.</ErrorState>;
  if (!text) return <div role="status" aria-label="Loading the text" className="grid gap-3"><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-1/2" /></div>;
  return (
    <>
      <RichText value={text.body} label={label} placeholder={placeholder} className={className} script={mode === "prose" ? undefined : mode} names={names} about={about} onReady={ready} onChange={(read) => store.bodyChanged(id, read)} onFlag={(quote, apply) => setFlagging({ quote, apply })}
        onFlagClick={(flagId) => toast({ title: "Flagged", description: "Resolve it when it’s done.", action: { label: "Resolve", onClick: () => void clearFlag(flagId).then(() => { unmark(flagId); void store.reload(); }, (e) => toast({ title: "That flag wasn’t resolved", description: messageOf(e), error: true })) } })} />
      {flagging && <FlagDialog about={flagging.quote} onClose={() => setFlagging(null)} onSave={async (kind: FlagKind, note) => {
        const flagId = crypto.randomUUID(); flagging.apply(flagId, kind);
        try { await flagSpot({ id: flagId, entryId: id, kind, note, place: "text", quote: flagging.quote.slice(0, 2000) }); void store.reload(); } catch (e) { unmark(flagId); throw e; }
      }} />}
    </>
  );
}
