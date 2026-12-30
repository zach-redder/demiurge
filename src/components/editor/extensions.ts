import { Mark, mergeAttributes, Node, type Extensions } from "@tiptap/core";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import type { ComponentType } from "react";
import StarterKit from "@tiptap/starter-kit";
import type { FlagKind } from "@/lib/world";
import { flagAccent } from "./flag-look";
import { scriptNodes } from "./script";
import { lineKinds, type LineKind, type ScriptMode } from "@/lib/work";
import { AudioView, CardView, GalleryView, ImageView, VideoView } from "./views";

const attr = (name: string, fallback: unknown = null) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => { const v = el.getAttribute(`data-${name.toLowerCase()}`); try { return v === null ? fallback : JSON.parse(v); } catch { return v; } },
  renderHTML: (attrs: Record<string, unknown>) => (attrs[name] === null || attrs[name] === undefined ? {} : { [`data-${name.toLowerCase()}`]: JSON.stringify(attrs[name]) }),
});

/** A link to another page. It holds the page's id; the name shown is looked up, so renaming never breaks it. */
export const Mention = Node.create({
  name: "mention", group: "inline", inline: true, atom: true, selectable: true, draggable: false,
  addAttributes: () => ({ id: attr("id"), title: attr("title", ""), label: attr("label"), missing: { default: false, rendered: false } }),
  parseHTML: () => [{ tag: "a[data-mention]" }],
  renderHTML: ({ node, HTMLAttributes }) => ["a", mergeAttributes(HTMLAttributes, { "data-mention": "", href: `/e/${node.attrs.id}`, class: node.attrs.missing ? "mention mention-missing" : "mention", ...(node.attrs.missing ? { title: "This page is in the trash" } : {}) }), String(node.attrs.label || node.attrs.title)],
  renderText: ({ node }) => String(node.attrs.label || node.attrs.title),
});

export const Flag = Mark.create({
  name: "flag", inclusive: false, excludes: "",
  addAttributes: () => ({ id: attr("id"), kind: attr("kind", "work") }),
  parseHTML: () => [{ tag: "mark[data-flag]" }],
  renderHTML: ({ mark, HTMLAttributes }) => ["mark", mergeAttributes(HTMLAttributes, { "data-flag": mark.attrs.id, "data-accent": flagAccent[mark.attrs.kind as FlagKind] ?? "ember", class: "flagged" }), 0],
});

const calloutAccent: Record<string, string> = { note: "pale", idea: "brass", question: "violet", warning: "ember" };
export const Callout = Node.create({
  name: "callout", group: "block", content: "block+", defining: true,
  addAttributes: () => ({ kind: attr("kind", "note") }),
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML: ({ node, HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-callout": "", "data-accent": calloutAccent[node.attrs.kind as string] ?? "pale", class: "callout" }), 0],
  addKeyboardShortcuts() {
    return { Backspace: () => { const { $from, empty } = this.editor.state.selection; return empty && $from.parentOffset === 0 && $from.depth > 1 && $from.node(-1).type.name === this.name && $from.index(-1) === 0 ? this.editor.commands.lift(this.name) : false; } };
  },
});

const block = (name: string, attrs: Record<string, unknown>, view: ComponentType<ReactNodeViewProps>) => Node.create({
  name, group: "block", atom: true, draggable: true, selectable: true,
  addAttributes: () => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, attr(k, v)])),
  parseHTML: () => [{ tag: `div[data-block="${name}"]` }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-block": name })],
  addNodeView: () => ReactNodeViewRenderer(view),
});

/** Everything a page's text can hold. Saved text is checked against this list, so removing one would drop content. */
export const extensions = (placeholder = "", mode?: ScriptMode): Extensions => [
  StarterKit.configure({ heading: { levels: [2, 3, 4] }, underline: false, link: { openOnClick: false, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } }, trailingNode: { notAfter: ["paragraph", "line", "cue"] }, dropcursor: { class: "drop-line", color: false, width: 2 } }),
  TaskList, TaskItem.configure({ nested: true }), TableKit.configure({ table: { resizable: false } }),
  Details.configure({ persist: true }), DetailsSummary, DetailsContent,
  Placeholder.configure({ placeholder: ({ node, editor }) => (node.type.name === "detailsSummary" ? "Name this toggle" : node.type.name === "seen" ? "What’s on screen" : node.type.name === "heard" ? "What’s heard" : node.type.name === "line" ? (mode && lineKinds[mode]?.[node.attrs.kind as LineKind]?.hint) || (mode === "verse" && editor.isEmpty ? placeholder : "") : placeholder), includeChildren: true }),
  Mention, Flag, Callout, ...scriptNodes,
  block("image", { assetId: null, caption: "" }, ImageView), block("gallery", { assetIds: [] }, GalleryView), block("audio", { assetId: null, caption: "" }, AudioView),
  block("video", { assetId: null, url: "", caption: "" }, VideoView), block("entryCard", { id: null }, CardView),
];
