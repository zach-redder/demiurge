"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { setKind } from "@/components/editor/script";
import type { Editor } from "@/components/editor/rich-text";
import { QuietText } from "@/components/entry/quiet";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/pickers";
import { acrostic, outlineOf, syllables, verseLines } from "@/lib/craft";
import type { Doc } from "@/lib/doc";
import { scriptPages } from "@/lib/papers";
import { childrenOf } from "@/lib/work-state";
import { lineKinds, type LineKind, type ScriptMode } from "@/lib/work";
import type { WorkPart } from "@/server/world/work";
import { useFacts, useWork } from "./context";
import { Desk } from "./desk";
import { PartMenu, PartTitle } from "./part-card";
import { PartNotice, PartText } from "./part-text";

/** Reads an open editor's text a moment after it changes, so nothing extra happens on a keystroke. */
export function useReading<T>(editor: Editor | null, read: (doc: Doc) => T, empty: T): T {
  const [got, setGot] = useState(empty);
  useEffect(() => {
    if (!editor) return; let timer = 0;
    const now = () => setGot(read(editor.getJSON() as Doc)), soon = () => { window.clearTimeout(timer); timer = window.setTimeout(now, 400); };
    timer = window.setTimeout(now, 0); editor.on("update", soon); return () => { window.clearTimeout(timer); editor.off("update", soon); };
  }, [editor, read]);
  return got;
}
/** What the line with the cursor is, and a way to change it without a Tab key. */
function KindPicker({ editor, mode }: { editor: Editor; mode: ScriptMode }) {
  const kinds = Object.entries(lineKinds[mode] ?? {}), [kind, setNow] = useState("");
  useEffect(() => { const look = () => setNow((editor.getAttributes("line").kind as string | undefined) ?? ""); editor.on("transaction", look); return () => { editor.off("transaction", look); }; }, [editor]);
  if (!kinds.length) return null;
  return <div className="w-menu"><Select aria-label="Kind of line" placeholder="Kind of line" value={kind} onValueChange={(k) => { setKind(editor, k as LineKind); editor.commands.focus(); }} options={kinds.map(([value, k]) => ({ value, label: k!.label }))} /></div>;
}
const headOf: Partial<Record<ScriptMode, [LineKind, string]>> = { screenplay: ["heading", "Scenes"], comic: ["page", "Pages"], lyrics: ["section", "Verses and choruses"] };
export function jumpTo(editor: Editor, index: number) {
  let pos = 0; editor.state.doc.forEach((_, at, i) => { if (i === index) pos = at; });
  editor.chain().setTextSelection(pos + 1).focus(null, { scrollIntoView: false }).run(); const el = editor.view.nodeDOM(pos); if (el instanceof HTMLElement) el.scrollIntoView({ block: "center" });
}
function Outline({ editor, mode }: { editor: Editor | null; mode: ScriptMode }) {
  const [kind, name] = headOf[mode] ?? ["heading", ""], read = useCallback((d: Doc) => outlineOf(d, kind), [kind]), list = useReading(editor, read, []);
  return (
    <nav aria-label={name}><h2 className="mb-2 px-2 text-ui-sm font-medium text-muted">{name}</h2>
      {list.length ? <ol className="grid">{list.map((l) => <li key={l.index}><button type="button" onClick={() => editor && jumpTo(editor, l.index)} className="flex min-h-8 w-full items-center gap-2 rounded-control px-2 text-left text-ui-sm transition-colors hover:bg-raised max-md:min-h-touch"><span className="w-6 shrink-0 text-ui-xs tabular-nums text-faint">{l.n}</span><span className="truncate">{l.text || "Untitled"}</span></button></li>)}</ol> : <p className="px-2 text-ui-sm text-faint">They appear here as you write them.</p>}
    </nav>
  );
}
const keysIn: Partial<Record<ScriptMode, string>> = {
  screenplay: "Tab changes what a line is, Enter goes on to what usually comes next. A line that starts with INT. or EXT. becomes a heading.", comic: "Tab changes what a line is, Enter goes on to what usually comes next.",
  lyrics: "Tab turns a line into the name of a section, such as Chorus.", columns: "Tab or Enter moves from picture to sound, then to the next row.", verse: "Spaces, indents and empty lines stay exactly as you type them. Tab indents.",
};

/** One script with its tools: the kind of line, the places in it, and its length. */
export function ScriptText({ part, mode, label, onEditor, count }: { /** Says how many words, where nothing else does */ count?: boolean; part: WorkPart; mode: ScriptMode; label: string; onEditor?: (e: Editor | null) => void }) {
  const { root, s } = useWork(), { linked } = useFacts(), [editor, setEditor] = useState<Editor | null>(null), cast = linked(root, "cast");
  const names = useCallback(() => cast.flatMap((id) => s.pages.find((p) => p.id === id)?.title ?? []), [cast, s.pages]);
  const ready = useCallback((e: Editor | null) => { setEditor(e); onEditor?.(e); }, [onEditor]);
  const pages = useReading(editor, useCallback((doc: Doc) => scriptPages(doc, mode), [mode]), 0);
  return (
    <>
      <PartNotice id={part.id} />
      {editor && lineKinds[mode] && <div className="sticky top-12 z-10 mb-6 flex items-center gap-4 border-b bg-canvas py-2"><KindPicker editor={editor} mode={mode} />{pages > 0 && <span className="ml-auto text-ui-sm tabular-nums text-muted">{pages} {pages === 1 ? "page" : "pages"}{mode === "screenplay" && `, about ${pages} ${pages === 1 ? "minute" : "minutes"}`}</span>}</div>}
      <PartText key={part.id} id={part.id} mode={mode} label={label} names={names} onReady={ready} placeholder="Write the first line" className={mode === "columns" ? "" : "max-w-measure"} />
      <p className="mt-12 max-w-measure border-t pt-3 text-ui-xs text-muted">{count && `${part.words.toLocaleString()} words. `}{keysIn[mode]}</p>
    </>
  );
}
/** A piece written as numbered drafts, one open at a time. */
export function Drafts({ mode, noun, side }: { mode: ScriptMode; noun: string; side?: (o: { editor: Editor | null; draft: WorkPart }) => ReactNode }) {
  const { store, s, root, part, go } = useWork(), { title } = useFacts(), [editor, setEditor] = useState<Editor | null>(null), drafts = childrenOf(s, root.id, "draft"), now = drafts.find((d) => d.id === part) ?? drafts.at(-1);
  const first = () => go({ part: store.add("draft", root.id, { title: "First draft" }) });
  const next = () => { if (!now) return; const newId = crypto.randomUUID(); store.do({ op: "part.copy", id: now.id, newId, title: `Draft ${drafts.length + 1}` }); go({ part: newId }); };
  if (!now) return <EmptyState icon="scroll" title={`No ${noun} yet`} action={<Button data-edits look="primary" onClick={first}><PlusIcon aria-hidden className="size-4" />Start the first draft</Button>}>{keysIn[mode]}</EmptyState>;
  const list = (
    <div className="grid gap-6">
      <section aria-label="Drafts"><h2 className="mb-2 px-2 text-ui-sm font-medium text-muted">Drafts</h2><ol>{[...drafts].reverse().map((d) => <li key={d.id}><button type="button" aria-current={d === now || undefined} onClick={() => go({ part: d.id })} className="flex min-h-8 w-full items-center gap-2 rounded-control px-2 text-left text-ui-sm transition-colors hover:bg-raised aria-[current=true]:bg-raised max-md:min-h-touch"><span className="grow truncate">{title(d)}</span><span className="text-ui-xs tabular-nums text-faint">{d.words.toLocaleString()}</span></button></li>)}</ol>
        <Button data-edits size="sm" look="quiet" onClick={next}><PlusIcon aria-hidden className="size-4" />New draft from this one</Button></section>
      {headOf[mode] && <Outline editor={editor} mode={mode} />}
    </div>
  );
  return (
    <Desk leftName={headOf[mode] ? `Drafts and ${headOf[mode]![1].toLowerCase()}` : "Drafts"} left={() => list} right={side?.({ editor, draft: now })}>
      <header className="mb-2 flex items-start gap-3"><div className="min-w-0 grow"><PartTitle part={now} /></div><PartMenu part={now} /></header>
      <ScriptText key={now.id} part={now} mode={mode} label={`Text of ${title(now)}`} onEditor={setEditor} count />
    </Desk>
  );
}
const readVerse = (d: Doc) => verseLines(d);
/** Help for a poem with rules: its first letters, and about how long each line is. */
export function VerseHelp({ editor }: { editor: Editor | null }) {
  const { store, root } = useWork(), lines = useReading<string[]>(editor, readVerse, []), first = acrostic(lines);
  return (
    <div className="grid gap-4">
      <section className="rounded-card border bg-panel px-4 py-3 shadow-lit"><h2 className="mb-1 text-ui-sm text-muted">The rule, if it has one</h2><QuietText lines aria-label="The rule this poem follows" placeholder="Fourteen lines. First letters spell a name. No letter e." maxLength={4000} value={root.work.constraint ?? ""} onChange={(e) => store.save(root.id, { work: { constraint: e.target.value } })} className="text-ui-sm" /></section>
      <section className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit"><h2 className="mb-1 text-muted">First letters</h2><p className="break-words font-reading text-prose">{first || "Nothing yet"}</p></section>
      {lines.some((l) => l.trim()) && <section className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit"><h2 className="mb-2 text-muted">Syllables, roughly</h2><ol className="grid gap-1">{lines.map((l, i) => (l.trim() ? <li key={i} className="flex gap-3"><span className="w-6 shrink-0 text-right tabular-nums text-brass">{syllables(l)}</span><span className="truncate text-muted">{l.trim()}</span></li> : <li key={i} aria-hidden className="h-2" />))}</ol><p className="mt-2 text-ui-xs text-faint">Counted from English spelling, so names may be off.</p></section>}
    </div>
  );
}
