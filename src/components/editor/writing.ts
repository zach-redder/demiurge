import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { popupOpen } from "@/components/ui/popup-open";
import { glide, seenHeight } from "@/components/ui/glide";

export const writingKey = new PluginKey("writing");
/** The paragraphs being worked on. Everything else is dimmed by the style sheet. */
function here(state: EditorState) {
  const { from, to } = state.selection, found: Decoration[] = [], mark = (pos: number, size: number) => found.push(Decoration.node(pos, pos + size, { class: "now" }));
  state.doc.nodesBetween(from, to, (n, pos) => { if (!n.isTextblock) return true; mark(pos, n.nodeSize); return false; });
  if (!found.length) state.doc.nodesBetween(from, to, (n, pos) => { mark(pos, n.nodeSize); return false; });
  return DecorationSet.create(state.doc, found);
}
/** Brings the line with the caret to the middle of the window, a little above, where eyes rest. */
export function centre(view: EditorView) { const c = view.coordsAtPos(view.state.selection.head); glide((c.top + c.bottom) / 2 - seenHeight() * 0.45); }

/** Focus mode: the line being written stays where it is and the text moves past it. */
export function writing(leave: () => void) {
  // A click must never move the page under the mouse, or selecting would be impossible.
  let mouse = false; const typed = () => { mouse = false; return false; };
  return new Plugin({
    key: writingKey,
    props: {
      decorations: here,
      // Escape would otherwise select the paragraph. An open list of suggestions still takes it first.
      handleKeyDown: (_, e) => { if (e.key !== "Escape" || e.isComposing || popupOpen()) return false; leave(); return true; },
      handleScrollToSelection: () => !mouse,
      handleDOMEvents: { mousedown: () => { mouse = true; return false; }, keydown: typed, beforeinput: typed },
    },
    view: () => ({ update(view, before) { if (!mouse && view.hasFocus() && !(before.doc.eq(view.state.doc) && before.selection.eq(view.state.selection))) centre(view); } }),
  });
}
