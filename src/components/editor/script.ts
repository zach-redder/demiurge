import { Extension, mergeAttributes, Node, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { docOf, plainText, type Doc } from "@/lib/doc";
import { lineKinds, type LineKind, type ScriptMode } from "@/lib/work";

/** One line of a script, a lyric or a poem. Its kind says what it is; the workspace decides how that looks. */
export const Line = Node.create({
  name: "line", group: "block", content: "inline*", defining: true,
  addAttributes: () => ({
    kind: { default: "text", parseHTML: (el) => el.getAttribute("data-line") ?? "text", renderHTML: (a) => ({ "data-line": a.kind }) },
    /** For a comic page: which panel layout it's drawn with */
    layout: { default: null, parseHTML: (el) => el.getAttribute("data-layout"), renderHTML: (a) => (a.layout ? { "data-layout": a.layout } : {}) },
  }),
  parseHTML: () => [{ tag: "p[data-line]", priority: 60, preserveWhitespace: "full" }],
  renderHTML: ({ HTMLAttributes }) => ["p", mergeAttributes(HTMLAttributes), 0],
});
const side = (name: "seen" | "heard") => Node.create({
  name, content: "inline*", isolating: true, defining: true,
  parseHTML: () => [{ tag: `div[data-side="${name}"]` }], renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-side": name }), 0],
});
/** One row of a two-column script: what's on screen, and what's heard with it. */
export const Cue = Node.create({
  name: "cue", group: "block", content: "seen heard", isolating: true, defining: true, draggable: false,
  parseHTML: () => [{ tag: "div[data-cue]" }], renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-cue": "" }), 0],
});
export const scriptNodes = [Line, Cue, side("seen"), side("heard")];

export const firstKind = (mode: ScriptMode): LineKind => ({ screenplay: "heading", comic: "page", lyrics: "section" } as Partial<Record<ScriptMode, LineKind>>)[mode] ?? "text";
/** What a line is when nothing says otherwise. */
export const plainKind = (mode: ScriptMode): LineKind => ({ screenplay: "action", comic: "panel", lyrics: "lyric" } as Partial<Record<ScriptMode, LineKind>>)[mode] ?? "text";
const cue = (seen: Doc[] = [], heard: Doc[] = []): Doc => ({ type: "cue", content: [{ type: "seen", ...(seen.length ? { content: seen } : {}) }, { type: "heard", ...(heard.length ? { content: heard } : {}) }] });
export const emptyScript = (mode: ScriptMode): Doc => docOf(mode === "columns" ? cue() : { type: "line", attrs: { kind: firstKind(mode) } });

/** Text from elsewhere, read as a script: each paragraph becomes a line or a row. Pictures and other blocks stay as they are. */
export function asScript(doc: Doc | null, mode: ScriptMode): Doc {
  if (!doc?.content?.length || !plainText(doc).trim() && doc.content.every((n) => n.type === "paragraph")) return emptyScript(mode);
  return docOf(...doc.content.map((n) => (n.type === "paragraph" || n.type === "heading" || (mode === "columns" && n.type === "line") ? (mode === "columns" ? cue([], n.content) : { type: "line", attrs: { kind: n.type === "heading" ? firstKind(mode) : plainKind(mode) }, ...(n.content ? { content: n.content } : {}) }) : n)));
}

const SLUG = /^(INT|EXT|EST|INT\.?\s?\/\s?EXT|I\s?\/\s?E)[.\s]/i, CUT = /^[A-Z][A-Z\s]*TO:$|^FADE (IN|OUT)[.:]?$/;
type Opts = { mode: ScriptMode; /** Names from the piece's cast */ names: () => string[] };
const lineAt = (state: EditorState) => { const { $from } = state.selection, n = $from.parent; return n.type.name === "line" ? { node: n, kind: n.attrs.kind as LineKind, pos: $from.before(), atEnd: state.selection.empty && $from.parentOffset === n.content.size } : null; };

export function setKind(editor: Editor, kind: LineKind) {
  return editor.commands.command(({ tr, state }) => {
    const { from, to } = state.selection; let any = false;
    state.doc.nodesBetween(from, to, (n, pos) => { if (n.type.name === "line") { tr.setNodeMarkup(pos, undefined, { ...n.attrs, kind, layout: kind === "page" ? n.attrs.layout : null }); any = true; } });
    return any;
  });
}

/** The name or place being typed, finished from ones already used. */
export function ghostOf(state: EditorState, o: Opts): string {
  const at = lineAt(state); if (!at?.atEnd || (at.kind !== "character" && at.kind !== "heading")) return "";
  const typed = at.node.textContent; if (!typed.trim()) return "";
  const known = new Set(at.kind === "character" ? o.names() : []);
  state.doc.forEach((n, pos) => { if (pos !== at.pos && n.type.name === "line" && n.attrs.kind === at.kind) known.add(n.textContent.replace(/\s*\((V\.?O\.?|O\.?S\.?|CONT[’']?D)\)\s*$/i, "").trim()); });
  const hit = [...known].find((k) => k.length > typed.length && k.toLowerCase().startsWith(typed.toLowerCase()));
  return hit ? hit.slice(typed.length) : "";
}

export function pressEnter(editor: Editor, { mode }: Opts): boolean {
  const { state } = editor, { $from, empty } = state.selection, kinds = lineKinds[mode];
  if (mode === "columns") {
    if ($from.parent.type.name === "seen") return editor.commands.command(({ tr }) => { tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1)).scrollIntoView(); return true; });
    if ($from.parent.type.name !== "heard") return false;
    return editor.commands.command(({ tr, state: s }) => { const end = $from.after($from.depth - 1); tr.insert(end, s.schema.nodeFromJSON(cue())); tr.setSelection(TextSelection.create(tr.doc, end + 2)).scrollIntoView(); return true; });
  }
  const at = lineAt(state); if (!at) return false;
  if (!kinds) return editor.commands.splitBlock();
  // Enter on an empty line means "not this": it goes back to the plain kind.
  if (!at.node.content.size && at.kind !== plainKind(mode)) return setKind(editor, plainKind(mode));
  if (!empty || !at.atEnd) return editor.commands.splitBlock({ keepMarks: true });
  const text = at.node.textContent.trim();
  const kind: LineKind = mode === "screenplay" && at.kind === "action" && SLUG.test(text) ? "heading" : mode === "screenplay" && at.kind === "action" && CUT.test(text) ? "transition" : at.kind;
  return editor.commands.command(({ tr, state: s }) => {
    if (kind !== at.kind) tr.setNodeMarkup(at.pos, undefined, { ...at.node.attrs, kind });
    const end = at.pos + at.node.nodeSize; tr.insert(end, s.schema.nodes.line.create({ kind: kinds[kind]?.enter ?? plainKind(mode) }));
    tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView(); return true;
  });
}

const INDENT = "    ";
export function pressTab(editor: Editor, o: Opts, back = false): boolean {
  const { state } = editor, { $from } = state.selection, { mode } = o, kinds = lineKinds[mode];
  if (mode === "columns") {
    const here = $from.parent.type.name; if (here !== "seen" && here !== "heard") return false;
    const row = $from.before($from.depth - 1), node = $from.node($from.depth - 1);
    const to = back ? (here === "heard" ? row + 2 : row > 0 ? row - 2 : null) : here === "seen" ? $from.after() + 1 : row + node.nodeSize < state.doc.content.size ? row + node.nodeSize + 2 : null;
    if (to === null) return back ? true : pressEnter(editor, o);
    return editor.commands.command(({ tr }) => { tr.setSelection(TextSelection.near(tr.doc.resolve(to))).scrollIntoView(); return true; });
  }
  const at = lineAt(state); if (!at) return false;
  if (!kinds) {
    if (!back) return editor.commands.command(({ tr }) => { tr.insertText(INDENT); return true; });
    const lead = /^ {1,4}/.exec(at.node.textContent)?.[0].length ?? 0;
    return lead ? editor.commands.command(({ tr }) => { tr.delete(at.pos + 1, at.pos + 1 + lead); return true; }) : true;
  }
  const rest = back ? "" : ghostOf(state, o); if (rest) return editor.commands.command(({ tr }) => { tr.insertText(rest); return true; });
  const next = back ? (Object.entries(kinds).find(([, k]) => k!.tab === at.kind)?.[0] as LineKind | undefined) ?? plainKind(mode) : kinds[at.kind]?.tab ?? plainKind(mode);
  return setKind(editor, next);
}

/** What the keys do in a script, and the shapes a script keeps whatever is pasted into it. */
export type ScriptStorage = { /** Names to offer, when they change after the editor was made */ names: (() => string[]) | null };
export const ScriptKeys = Extension.create<Opts, ScriptStorage>({
  name: "scriptKeys", priority: 1000,
  addOptions: () => ({ mode: "screenplay", names: () => [] }), addStorage: () => ({ names: null }),
  addKeyboardShortcuts() {
    const { storage, options } = this, o: Opts = { mode: options.mode, names: () => (storage.names ?? options.names)() }, kinds = Object.keys(lineKinds[o.mode] ?? {}) as LineKind[];
    return {
      Enter: () => pressEnter(this.editor, o), Tab: () => pressTab(this.editor, o), "Shift-Tab": () => pressTab(this.editor, o, true),
      Backspace: () => {
        const { $from, empty } = this.editor.state.selection; if (!empty || $from.parentOffset) return false;
        if ($from.parent.type.name === "seen" || $from.parent.type.name === "heard") {
          const row = $from.node($from.depth - 1), pos = $from.before($from.depth - 1); if (row.textContent) return $from.parent.type.name === "seen";
          return this.editor.state.doc.childCount === 1 || this.editor.commands.command(({ tr }) => { tr.delete(pos, pos + row.nodeSize).setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, pos - 1)), -1)).scrollIntoView(); return true; });
        }
        return false;
      },
      ...Object.fromEntries(kinds.map((k, i) => [`Alt-${i + 1}`, () => setKind(this.editor, k)])),
    };
  },
  addProseMirrorPlugins() {
    const { storage, options } = this, o: Opts = { mode: options.mode, names: () => (storage.names ?? options.names)() };
    return [new Plugin({
      key: new PluginKey("scriptKeys"),
      appendTransaction: (trs, _, state) => {
        if (!trs.some((t) => t.docChanged)) return null;
        const wrong: { n: PMNode; pos: number }[] = []; state.doc.forEach((n, pos) => { if (n.type.name === "paragraph" || (o.mode === "columns" && n.type.name === "line")) wrong.push({ n, pos }); });
        if (!wrong.length) return null;
        const tr = state.tr;
        for (const { n, pos } of wrong.reverse()) {
          if (o.mode !== "columns") tr.setNodeMarkup(pos, state.schema.nodes.line, { kind: plainKind(o.mode), layout: null });
          else tr.replaceWith(pos, pos + n.nodeSize, state.schema.nodes.cue.create(null, [state.schema.nodes.seen.create(), state.schema.nodes.heard.create(null, n.content)]));
        }
        return tr;
      },
      props: {
        decorations: (state) => { const rest = ghostOf(state, o); return rest ? DecorationSet.create(state.doc, [Decoration.widget(state.selection.from, () => { const el = document.createElement("span"); el.className = "ghost"; el.textContent = rest; el.setAttribute("aria-hidden", "true"); return el; }, { side: 1, key: rest })]) : null; },
        // Verse is pasted as it was typed: every space and every empty line.
        handlePaste: (view, event) => {
          const text = event.clipboardData?.getData("text/plain"); if (o.mode !== "verse" || !text || event.clipboardData?.files.length) return false;
          const { schema, tr } = view.state, lines = text.replace(/\r\n?/g, "\n").replace(/\t/g, INDENT).split("\n").map((l) => schema.nodes.line.create({ kind: "text" }, l ? schema.text(l) : null));
          view.dispatch(tr.replaceSelection(new Slice(Fragment.from(lines), 1, 1)).scrollIntoView()); return true;
        },
        attributes: { class: `script script-${o.mode}` },
      },
    })];
  },
});
