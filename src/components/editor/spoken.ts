import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { glide, seenHeight } from "@/components/ui/glide";
import { pieces, type Source } from "@/lib/speech";
import { flatten } from "./notes";

type Span = { from: number; to: number };
const spokenKey = new PluginKey<Span | null>("spoken");
/** Marks the sentence being read. Like the editor's notes, it's drawn over the text and never saved with it. */
const spoken = () => new Plugin<Span | null>({
  key: spokenKey,
  state: {
    init: () => null,
    apply(tr, was) { const to = tr.getMeta(spokenKey) as Span | undefined; if (to) return to; return was && tr.docChanged ? { from: tr.mapping.map(was.from, -1), to: tr.mapping.map(was.to, -1) } : was; },
  },
  props: { decorations: (state) => { const s = spokenKey.getState(state); return s && s.to > s.from ? DecorationSet.create(state.doc, [Decoration.inline(s.from, s.to, { class: "spoken" })]) : null; } },
});

/** An open text as something to read. It's cut again at every step, so it can be written in while it's read. */
export function readable(editor: Editor, title: string, from: "start" | "caret"): Source {
  return {
    title,
    move(step) {
      if (editor.isDestroyed) return null;
      if (!spokenKey.get(editor.state)) editor.registerPlugin(spoken());
      const f = flatten(editor.state.doc), all = pieces(f.text).map((p) => ({ from: f.at[p.from], to: f.at[p.to - 1] + 1, text: p.text })), now = spokenKey.getState(editor.state), caret = editor.state.selection.from;
      const to = !now ? (from === "caret" ? all.find((p) => p.to > caret) : undefined) ?? all[0] : step === 1 ? all.find((p) => p.from >= now.to) : step === -1 ? all.findLast((p) => p.to <= now.from) ?? all[0] : all.find((p) => p.to > now.from);
      if (!to) return null;
      // The page follows, unless the owner has scrolled away to look at something else.
      const high = seenHeight(), at = now ? editor.view.coordsAtPos(now.from).top : null, follow = at === null || (at > 0 && at < high);
      editor.view.dispatch(editor.state.tr.setMeta(spokenKey, { from: to.from, to: to.to }));
      const { top } = editor.view.coordsAtPos(to.from), { bottom } = editor.view.coordsAtPos(to.to, -1);
      if (follow && (top < high * 0.15 || bottom > high * 0.7)) glide(top - high * 0.35);
      return to.text;
    },
    clear() { if (!editor.isDestroyed) editor.unregisterPlugin(spokenKey); },
  };
}
