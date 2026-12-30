/** Reading rich text without an editor. The body is Tiptap JSON. */
export type Doc = { type: string; attrs?: Record<string, unknown>; content?: Doc[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] };

const INLINE = new Set(["text", "mention", "hardBreak"]);
const isTextBlock = (n: Doc) => Boolean(n.content?.length) && n.content!.every((c) => INLINE.has(c.type));

export function* walk(node: Doc | null | undefined): Generator<Doc> {
  if (!node) return;
  yield node;
  for (const child of node.content ?? []) yield* walk(child);
}

type Titles = (id: string) => string | undefined;
const inline = (n: Doc, titles?: Titles): string =>
  n.type === "text" ? (n.text ?? "") : n.type === "hardBreak" ? "\n" : n.type === "mention" ? mentionText(n, titles) : (n.content ?? []).map((c) => inline(c, titles)).join("");
export const mentionText = (n: Doc, titles?: Titles) => String(n.attrs?.label || titles?.(String(n.attrs?.id)) || n.attrs?.title || "");

/** One line per block, for search and word counts. */
export function plainText(doc: Doc | null | undefined, titles?: Titles) {
  const lines: string[] = [];
  const visit = (n: Doc) => {
    if (isTextBlock(n)) lines.push(inline(n, titles));
    else n.content?.forEach(visit);
  };
  if (doc) visit(doc);
  return lines.join("\n");
}
export const countWords = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

/** The sentence around a position, kept short enough to show in a list. */
export function sentenceAt(text: string, start: number, end: number, max = 240) {
  let from = 0;
  for (const m of text.matchAll(/[.!?…]["'”’)]*\s+|\n+/g)) {
    const stop = m.index + m[0].length;
    if (stop <= start) from = stop;
    else if (m.index >= end) { text = text.slice(0, m.index + m[0].trimEnd().length); break; }
  }
  if (text.length - from <= max) return text.slice(from).trim();
  const room = Math.max(0, Math.floor((max - (end - start)) / 2)), a = Math.max(from, start - room), b = Math.min(text.length, end + room);
  return `${a > from ? "…" : ""}${text.slice(a, b).trim()}${b < text.length ? "…" : ""}`;
}

/** Every entry the text names, with the sentences that name it. Embedded cards count too. */
export function mentionsIn(doc: Doc | null | undefined, titles?: Titles) {
  const found = new Map<string, string[]>();
  const add = (id: unknown, sentence?: string) => {
    if (typeof id !== "string" || !id) return;
    const list = found.get(id) ?? found.set(id, []).get(id)!;
    if (sentence && !list.includes(sentence)) list.push(sentence);
  };
  for (const node of walk(doc)) {
    if (node.type === "entryCard") add(node.attrs?.id);
    if (!isTextBlock(node)) continue;
    const text = inline(node, titles);
    let at = 0;
    for (const child of node.content!) {
      const length = inline(child, titles).length;
      if (child.type === "mention") add(child.attrs?.id, sentenceAt(text, at, at + length));
      at += length;
    }
  }
  return found;
}

export function assetsIn(doc: Doc | null | undefined) {
  const ids = new Set<string>();
  for (const n of walk(doc)) {
    if (["image", "audio", "video"].includes(n.type) && typeof n.attrs?.assetId === "string") ids.add(n.attrs.assetId);
    if (n.type === "gallery" && Array.isArray(n.attrs?.assetIds)) for (const id of n.attrs.assetIds) if (typeof id === "string") ids.add(id);
  }
  return ids;
}

/** Text flags live as marks; this gathers the words each one covers. */
export function flagsIn(doc: Doc | null | undefined) {
  const quotes = new Map<string, string>();
  for (const n of walk(doc)) for (const m of n.marks ?? []) {
    if (m.type === "flag" && typeof m.attrs?.id === "string") quotes.set(m.attrs.id, (quotes.get(m.attrs.id) ?? "") + (n.type === "text" ? n.text : mentionText(n)));
  }
  return quotes;
}

export const headingsIn = (doc: Doc | null | undefined) =>
  [...walk(doc)].filter((n) => n.type === "heading").map((n) => ({ level: Number(n.attrs?.level ?? 1), text: inline(n) })).filter((h) => h.text.trim());

export const paragraph = (text: string): Doc => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) });
export const docOf = (...content: Doc[]): Doc => ({ type: "doc", content });
