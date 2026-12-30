"use client";

import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type ReactNode, type Ref } from "react";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icon";
import { HitRow } from "@/components/world/page-picker";
import { useWorld } from "@/components/world/context";
import { call, toParams } from "@/lib/api";
import { standsAlone } from "@/lib/work";
import { createPage } from "@/server/actions/entries";
import type { Hit } from "@/server/world/search";
import { useTools, type Tools } from "./tools";

type Keys = { onKeyDown: (e: KeyboardEvent) => boolean };
type Row = { key: string; node: ReactNode; run: () => void };

function List({ rows, label, at, setAt, note }: { rows: Row[]; label: string; at: number; setAt: (i: number) => void; note?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [at]);
  return (
    <div className="w-aside max-w-full rounded-card border bg-overlay font-ui shadow-overlay">
      {note && <p className="border-b px-3 py-2 text-ui-xs text-muted">{note}</p>}
      {rows.length > 0 && <div ref={box} role="listbox" aria-label={label} className="max-h-list overflow-y-auto p-1">
        {rows.map((r, i) => (
          <div key={r.key} role="option" aria-selected={i === at} tabIndex={-1} onMouseMove={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); r.run(); }} className={cx("flex min-h-8 cursor-pointer items-center gap-3 rounded-control px-2 py-1 text-ui-sm max-md:min-h-touch", i === at && "bg-raised")}>{r.node}</div>
        ))}
      </div>}
    </div>
  );
}
/** Arrow keys and Enter for a list. A new `scope`, such as another search, starts again from the top. */
function useKeys(ref: Ref<Keys>, rows: Row[], scope: string, extra?: (e: KeyboardEvent) => boolean, ready = true) {
  const [spot, setSpot] = useState({ scope, at: 0 }), waiting = useRef(false), current = spot.scope === scope ? Math.min(spot.at, Math.max(0, rows.length - 1)) : 0;
  const setAt = (at: number) => setSpot({ scope, at });
  // Enter pressed before the results for what's typed have arrived waits for them, instead of taking a stale one.
  useEffect(() => { if (ready && waiting.current) { waiting.current = false; rows[0]?.run(); } }, [ready, rows]);
  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (extra?.(e)) return true;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { setAt((current + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % Math.max(1, rows.length)); return true; }
      if (e.key === "Enter" || e.key === "Tab") { if (!ready) { waiting.current = true; return true; } if (!rows.length) return false; rows[current].run(); return true; }
      return false;
    },
  }));
  return [current, setAt] as const;
}

type Found = { for: string; hits: Hit[]; failed?: boolean };
type LinkProps = SuggestionProps<Found, { id: string; title: string }> & { ref: Ref<Keys> };
let lastType = "";
const remember = (typeId: string) => { lastType = typeId; };
const bare = (q: string) => q.replace(/\]{1,2}$/, "").trim();

function LinkList({ items, query, command, ref }: LinkProps) {
  const { types } = useWorld(), found = items[0], name = bare(query), ready = found?.for === name;
  const exact = ready ? found.hits.find((h) => h.title.toLowerCase() === name.toLowerCase()) : undefined;
  const [stage, setStage] = useState<{ name: string; filter: string; left?: boolean } | null>(null), [failed, setFailed] = useState(false), closed = useRef("");
  // Typing the closing brackets by hand finishes the link too: an exact name is linked, a new one asks for its type.
  const ended = ready && !found.failed && query.endsWith("]]") && Boolean(name), asks = ended && !exact;
  const naming = useMemo(() => (stage?.name === name ? (stage.left ? null : stage) : asks ? { name, filter: "" } : null), [stage, name, asks]);
  const rows = useMemo<Row[]>(() => {
    if (naming) {
      const make = async (typeId: string) => { try { remember(typeId); setFailed(false); command(await createPage({ typeId, title: name, stub: true })); } catch { setFailed(true); } };
      return types.filter((t) => standsAlone(t) && t.name.toLowerCase().includes(naming.filter.toLowerCase())).sort((a, b) => Number(b.id === lastType) - Number(a.id === lastType))
        .map((t) => ({ key: t.id, run: () => void make(t.id), node: <><span data-accent={t.accent} className="text-accent"><Icon name={t.icon} /></span>{t.name}</> }));
    }
    const hits = found?.hits ?? [], same = hits.some((h) => h.title.toLowerCase() === name.toLowerCase());
    return [
      ...hits.map((h) => ({ key: h.id, run: () => command(h), node: <HitRow hit={h} /> })),
      ...(name && !same && !found?.failed ? [{ key: "create", run: () => setStage({ name, filter: "" }), node: <><Icon name="plus" className="size-icon text-brass" />Create “{name}” as a stub</> }] : []),
    ];
  }, [naming, found, name, types, command]);
  const [at, setAt] = useKeys(ref, rows, `${name} ${naming?.filter ?? "-"}`, (e) => {
    if (!naming) return false;
    if (e.key === "Escape") { setStage({ name, filter: "", left: true }); return true; }
    if (e.key === "Backspace") { setStage(naming.filter ? { ...naming, filter: naming.filter.slice(0, -1) } : { name, filter: "", left: true }); return true; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { setStage({ ...naming, filter: naming.filter + e.key }); return true; }
    return false;
  }, Boolean(naming) || ready);
  useEffect(() => { if (ended && exact && closed.current !== query) { closed.current = query; command(exact); } }, [ended, exact, query, command]);
  const note = failed ? "That page wasn’t created. Try again." : naming ? <>What is “{name}”? {naming.filter ? <b className="font-medium text-text">{naming.filter}</b> : "Type to filter."}</> : found?.failed ? "The search didn’t go through. Check your connection." : !rows.length ? (ready ? "Type the name of a page." : "Searching") : undefined;
  return <List rows={rows} label={naming ? "Types" : "Pages"} at={at} setAt={setAt} note={note} />;
}

type Block = { label: string; icon: string; words: string; run: (editor: Editor, range: Range, tools: Tools) => void };
const put = (editor: Editor, node: object) => editor.chain().focus().insertContent(node).run();
const start = (e: Editor, r: Range) => e.chain().focus().deleteRange(r);
export const blocks: Block[] = [
  { label: "Heading", icon: "quotes", words: "title h2 section", run: (e, r) => start(e, r).setNode("heading", { level: 2 }).run() },
  { label: "Subheading", icon: "quotes", words: "h3 title", run: (e, r) => start(e, r).setNode("heading", { level: 3 }).run() },
  { label: "Bulleted list", icon: "stack", words: "unordered points ul", run: (e, r) => start(e, r).toggleBulletList().run() },
  { label: "Numbered list", icon: "stack", words: "ordered ol", run: (e, r) => start(e, r).toggleOrderedList().run() },
  { label: "Checklist", icon: "stack", words: "todo task", run: (e, r) => start(e, r).toggleTaskList().run() },
  { label: "Link to a page", icon: "link", words: "mention entry", run: (e, r) => start(e, r).insertContent("[[").run() },
  { label: "Page card", icon: "cube", words: "embed entry", run: (e, r, t) => { start(e, r).run(); t.page("Choose a page to show", (id) => put(e, { type: "entryCard", attrs: { id } })); } },
  { label: "Picture", icon: "image", words: "image photo upload", run: (e, r, t) => { start(e, r).run(); t.media("image", false, ([assetId]) => put(e, { type: "image", attrs: { assetId } })); } },
  { label: "Gallery", icon: "camera", words: "images pictures photos", run: (e, r, t) => { start(e, r).run(); t.media("image", true, (assetIds) => put(e, { type: "gallery", attrs: { assetIds } })); } },
  { label: "Sound", icon: "music", words: "audio music upload", run: (e, r, t) => { start(e, r).run(); t.media("audio", false, ([assetId]) => put(e, { type: "audio", attrs: { assetId } })); } },
  { label: "Video", icon: "video", words: "youtube instagram tiktok link embed", run: (e, r, t) => { start(e, r).run(); t.video((attrs) => put(e, { type: "video", attrs })); } },
  { label: "Quote", icon: "quotes", words: "blockquote", run: (e, r) => start(e, r).toggleBlockquote().run() },
  { label: "Note", icon: "note", words: "callout info", run: (e, r) => start(e, r).wrapIn("callout", { kind: "note" }).run() },
  { label: "Idea", icon: "lightbulb", words: "callout tip", run: (e, r) => start(e, r).wrapIn("callout", { kind: "idea" }).run() },
  { label: "Question", icon: "question", words: "callout open", run: (e, r) => start(e, r).wrapIn("callout", { kind: "question" }).run() },
  { label: "Warning", icon: "flame", words: "callout danger", run: (e, r) => start(e, r).wrapIn("callout", { kind: "warning" }).run() },
  { label: "Toggle", icon: "archive", words: "details collapse fold", run: (e, r) => start(e, r).setDetails().run() },
  { label: "Table", icon: "blueprint", words: "grid rows columns", run: (e, r) => start(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { label: "Divider", icon: "path", words: "line rule hr", run: (e, r) => start(e, r).setHorizontalRule().run() },
  { label: "Code", icon: "gear", words: "monospace", run: (e, r) => start(e, r).toggleCodeBlock().run() },
];
export const matching = (q: string) => blocks.filter((b) => `${b.label} ${b.words}`.toLowerCase().split(" ").some((w) => w.startsWith(q.toLowerCase())) || b.label.toLowerCase().startsWith(q.toLowerCase()));

function BlockList({ items, editor, range, ref }: SuggestionProps<Block> & { ref: Ref<Keys> }) {
  const tools = useTools(), rows = items.map((b) => ({ key: b.label, run: () => b.run(editor, range, tools), node: <><Icon name={b.icon} className="size-icon text-muted" />{b.label}</> }));
  const [at, setAt] = useKeys(ref, rows, rows.map((r) => r.key).join());
  return rows.length ? <List rows={rows} label="Blocks" at={at} setAt={setAt} /> : null;
}

/** Draws a list beside the cursor for as long as the trigger is being typed. */
function popup<I, S>(Component: ComponentType<SuggestionProps<I, S> & { ref: Ref<Keys> }>) {
  return () => {
    let view: ReactRenderer<Keys> | null = null, unmount: (() => void) | undefined;
    const stop = () => { unmount?.(); view?.destroy(); view = null; };
    return {
      onStart: (props: SuggestionProps<I, S>) => { view = new ReactRenderer(Component as ComponentType<never>, { props, editor: props.editor }) as ReactRenderer<Keys>; (view.element as HTMLElement).style.zIndex = "30"; unmount = props.mount(view.element as HTMLElement); },
      onUpdate: (props: SuggestionProps<I, S>) => view?.updateProps(props),
      onKeyDown: ({ event }: { event: KeyboardEvent }) => view?.ref?.onKeyDown(event) ?? false,
      onExit: stop,
    };
  };
}

export const Suggestions = Extension.create<{ /** Whether "/" offers blocks */ blocks: boolean }>({
  name: "suggestions",
  addOptions: () => ({ blocks: true }),
  addProseMirrorPlugins() {
    const { editor } = this, inCode = () => editor.isActive("codeBlock") || editor.isActive("code");
    return [
      Suggestion<Found, { id: string; title: string }>({
        editor, pluginKey: new PluginKey("links"), char: "[[", allowSpaces: true, allowedPrefixes: null, allow: () => !inCode(),
        items: async ({ query }) => {
          const q = bare(query);
          try { return [{ for: q, hits: (await call<{ items: Hit[] }>(`/api/search?${toParams({ q, limit: 8 })}`)).items }]; } catch { return [{ for: q, hits: [], failed: true }]; }
        },
        command: ({ editor: e, range, props }) => e.chain().focus().insertContentAt(range, { type: "mention", attrs: { id: props.id, title: props.title } }).run(),
        render: popup(LinkList),
      }),
      ...(this.options.blocks ? [Suggestion<Block>({ editor, pluginKey: new PluginKey("blocks"), char: "/", allow: () => !inCode(), items: ({ query }) => matching(query), render: popup(BlockList) })] : []),
    ];
  },
});
