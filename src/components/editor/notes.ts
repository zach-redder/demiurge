import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { evenly, findNames, leastChange, noteKinds, placeOf, type EditorNote, type Named } from "@/lib/editor";

/** A document as the plain text the server reads, with the place in the document of every letter. */
export function flatten(doc: PMNode, atom?: string) {
  let text = ""; const at: number[] = [], held = new Set<number>();
  const put = (s: string, pos: number, step: number) => { for (let i = 0; i < s.length; i++) at.push(pos + i * step); text += s; };
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    if (!n.childCount) return false;
    if (text) put("\n", pos, 0);
    n.forEach((c, offset) => { const p = pos + 1 + offset; if (c.isText) put(c.text!, p, 1); else if (c.type.name === "hardBreak") put("\n", p, 0); else if (c.type.name === "mention") { held.add(p); put(atom ?? String(c.attrs.label || c.attrs.title || ""), p, 0); } });
    return false;
  });
  return { text, at, held };
}
type Flat = ReturnType<typeof flatten>;
const span = (f: Flat, a: number, b: number): [number, number] => [f.at[a], f.at[b - 1] + 1];
export function rangeOf(f: Flat, n: Pick<EditorNote, "quote" | "before">): [number, number] | null { const p = placeOf(f.text, n.quote, n.before); return p && p[1] > p[0] ? span(f, ...p) : null; }

type Shown = { notes: EditorNote[]; set: DecorationSet };
export const notesKey = new PluginKey<Shown>("notes");
const textIn = (doc: PMNode, from: number, to: number) => doc.textBetween(from, to, "\n", (n) => (n.type.name === "hardBreak" ? "\n" : String(n.attrs.label || n.attrs.title || "")));
function draw(doc: PMNode, notes: EditorNote[]) {
  if (!notes.length) return DecorationSet.empty;
  const f = flatten(doc);
  return DecorationSet.create(doc, notes.flatMap((n) => { const r = n.place === "text" ? rangeOf(f, n) : null; return r ? [Decoration.inline(...r, { class: "noted", "data-note": n.id, "data-accent": noteKinds[n.kind].accent }, { id: n.id, quote: evenly(n.quote) })] : []; }));
}
/** Marks the editor's notes over the text. They're drawn, never written into it, so they can't be saved with it. */
export const Notes = Extension.create({
  name: "notes",
  addProseMirrorPlugins: () => [new Plugin<Shown>({
    key: notesKey,
    state: {
      init: () => ({ notes: [], set: DecorationSet.empty }),
      apply(tr, was) {
        const notes = tr.getMeta(notesKey) as EditorNote[] | undefined; if (notes) return { notes, set: draw(tr.doc, notes) };
        if (!tr.docChanged || !was.notes.length) return was;
        // Words that change under a note take its mark with them.
        const set = was.set.map(tr.mapping, tr.doc), gone = set.find().filter((d) => evenly(textIn(tr.doc, d.from, d.to)) !== (d.spec as { quote: string }).quote);
        return { notes: was.notes, set: gone.length ? set.remove(gone) : set };
      },
    },
    props: { decorations: (state) => notesKey.getState(state)?.set },
  })],
});
export function whereIs(state: EditorState, n: EditorNote): [number, number] | null {
  const d = notesKey.getState(state)?.set.find(undefined, undefined, (s) => (s as { id: string }).id === n.id)[0];
  return d ? [d.from, d.to] : rangeOf(flatten(state.doc), n);
}
/** The change a suggestion makes, or null when its words are gone or a link stands in the way. */
export function changeFor(state: EditorState, n: EditorNote) {
  const where = whereIs(state, n); if (!where || n.suggestion === null) return null;
  const f = flatten(state.doc), a = f.at.findIndex((p, i) => p === where[0] && evenly(f.text.slice(i, i + n.quote.length)) === evenly(n.quote)); if (a < 0) return null;
  const quote = f.text.slice(a, a + n.quote.length), c = leastChange(quote, n.suggestion); let from = a + c.from, to = a + c.to;
  // Taking words out leaves one space, not two, and none at the start of a line.
  const left = f.text[from - 1], right = f.text[to]; if (!c.text && to > from) { if (right === " " && (left === " " || left === "\n" || left === undefined)) to++; else if (left === " " && (right === "\n" || right === undefined)) from--; }
  if (from === to) { const pos = from && f.text[from - 1] !== "\n" ? f.at[from - 1] + 1 : f.at[from]; return pos === undefined ? null : { from: pos, to: pos, text: c.text }; }
  if (f.text.slice(from, to).includes("\n")) return null;
  const [start, end] = span(f, from, to); for (const p of f.held) if (p >= start && p < end) return null;
  return { from: start, to: end, text: c.text };
}

export type Unlinked = { id: string; title: string; text: string; from: number; to: number };
/** Pages the text names without linking to them, where each is first named. */
export function unlinked(doc: PMNode, pages: Named[], self: string): Unlinked[] {
  const linked = new Set([self]); doc.descendants((n) => { if (n.type.name === "mention" || n.type.name === "entryCard") linked.add(String(n.attrs.id)); });
  const f = flatten(doc, "\n"), title = new Map(pages.map((p) => [p.id, p.names[0]])), out = new Map<string, Unlinked>();
  for (const m of findNames(f.text, pages)) if (!linked.has(m.id) && !out.has(m.id)) { const [from, to] = span(f, m.from, m.to), $at = doc.resolve(from); if ($at.parent.type.spec.code || !$at.parent.canReplaceWith($at.index(), $at.index(), doc.type.schema.nodes.mention)) continue; out.set(m.id, { id: m.id, title: title.get(m.id) ?? m.text, text: m.text, from, to }); }
  return [...out.values()];
}
