import { plainText, type Doc } from "./doc";
import type { LineKind } from "./work";

const lines = (doc: Doc | null) => (doc?.content ?? []).flatMap((n, index) => (n.type === "line" ? [{ index, kind: (n.attrs?.kind ?? "text") as LineKind, text: plainText(n).trim(), layout: (n.attrs?.layout as string | null | undefined) ?? null }] : []));
/** The places to jump to in a script: scenes, comic pages, a song's sections. */
export const outlineOf = (doc: Doc | null, kind: LineKind) => lines(doc).filter((l) => l.kind === kind).map((l, i) => ({ index: l.index, n: i + 1, text: l.text }));
/** Who speaks in a script, once each, without "(V.O.)". */
export const speakersIn = (doc: Doc | null) => [...new Set(lines(doc).filter((l) => l.kind === "character" && l.text).map((l) => l.text.replace(/\s*\([^)]*\)\s*$/, "").toUpperCase()))];

// ---------------------------------------------------------------- comic pages
export type Box = [x: number, y: number, w: number, h: number];
export type PageLayout = { id: string; name: string; panels: Box[] };
const T = 1 / 3, H = 1 / 2;
/** How a page can be cut up, in parts of its width and height, read left to right. */
export const pageLayouts: PageLayout[] = [
  { id: "splash", name: "Splash", panels: [[0, 0, 1, 1]] },
  { id: "halves", name: "Two halves", panels: [[0, 0, 1, H], [0, H, 1, H]] }, { id: "inset", name: "Splash with inset", panels: [[0, 0, 1, 1], [0.55, 0.68, 0.4, 0.27]] },
  { id: "tiers", name: "Three tiers", panels: [[0, 0, 1, T], [0, T, 1, T], [0, 2 * T, 1, T]] }, { id: "wide-two", name: "Wide, then two", panels: [[0, 0, 1, 0.6], [0, 0.6, H, 0.4], [H, 0.6, H, 0.4]] }, { id: "tall-two", name: "Tall beside two", panels: [[0, 0, 0.45, 1], [0.45, 0, 0.55, H], [0.45, H, 0.55, H]] },
  { id: "quarters", name: "Quarters", panels: [[0, 0, H, H], [H, 0, H, H], [0, H, H, H], [H, H, H, H]] }, { id: "strips", name: "Four strips", panels: [[0, 0, 1, 0.25], [0, 0.25, 1, 0.25], [0, H, 1, 0.25], [0, 0.75, 1, 0.25]] }, { id: "wide-three", name: "Wide, then three", panels: [[0, 0, 1, 0.55], [0, 0.55, T, 0.45], [T, 0.55, T, 0.45], [2 * T, 0.55, T, 0.45]] },
  { id: "five", name: "Two, one, two", panels: [[0, 0, H, T], [H, 0, H, T], [0, T, 1, T], [0, 2 * T, H, T], [H, 2 * T, H, T]] }, { id: "stagger", name: "Staggered", panels: [[0, 0, 0.6, T], [0.6, 0, 0.4, T], [0, T, 1, T], [0, 2 * T, 0.4, T], [0.4, 2 * T, 0.6, T]] },
  { id: "six", name: "Six grid", panels: [0, 1, 2].flatMap((r): Box[] => [[0, r * T, H, T], [H, r * T, H, T]]) }, { id: "seven", name: "Wide, then six", panels: [[0, 0, 1, 0.4], ...[0, 1].flatMap((r) => [0, 1, 2].map((c): Box => [c * T, 0.4 + r * 0.3, T, 0.3]))] },
  { id: "eight", name: "Eight grid", panels: [0, 1, 2, 3].flatMap((r): Box[] => [[0, r / 4, H, 0.25], [H, r / 4, H, 0.25]]) }, { id: "nine", name: "Nine grid", panels: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c): Box => [c * T, r * T, T, T])) },
];
/** The chosen layout, or the first that fits the panels written. More than nine fall into rows of three. */
export function layoutFor(panels: number, chosen: string | null): PageLayout {
  const own = pageLayouts.find((l) => l.id === chosen); if (own) return own;
  const fits = pageLayouts.find((l) => l.panels.length === Math.max(1, panels)); if (fits) return fits;
  const rows = Math.ceil(panels / 3); return { id: "", name: `${panels} panels`, panels: Array.from({ length: panels }, (_, i): Box => [(i % 3) * T, Math.floor(i / 3) / rows, T, 1 / rows]) };
}
/** Read right to left, the same page is its mirror image. */
export const mirrored = ([x, y, w, h]: Box): Box => [1 - x - w, y, w, h];
export type ComicPage = { index: number; n: number; text: string; layout: string | null; panels: string[] };
export function comicPages(doc: Doc | null): ComicPage[] {
  const pages: ComicPage[] = [];
  for (const l of lines(doc)) { if (l.kind === "page") pages.push({ index: l.index, n: pages.length + 1, text: l.text, layout: l.layout, panels: [] }); else if (l.kind === "panel") { if (!pages.length) pages.push({ index: -1, n: 1, text: "", layout: null, panels: [] }); pages.at(-1)!.panels.push(l.text); } }
  return pages;
}
/** The script with one page's layout changed. */
export const withLayout = (doc: Doc, index: number, layout: string | null): Doc => ({ ...doc, content: doc.content?.map((n, i) => (i === index ? { ...n, attrs: { ...n.attrs, layout } } : n)) });

// ---------------------------------------------------------------- poems
export const verseLines = (doc: Doc | null) => (doc?.content ?? []).map((n) => plainText(n).replace(/\n+$/, ""));
/** The first letters of a poem's lines, with a break where a stanza ends. */
export const acrostic = (poem: string[]) => poem.map((l) => (l.trim() ? /\p{L}|\p{N}/u.exec(l)?.[0] ?? "" : " ")).join("").replace(/ +/g, " ").trim();
/** An estimate: runs of vowels, less a silent ending. English only, and wrong for some names. */
export function syllables(line: string) {
  return (line.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z]+(?:['’][a-z]+)?/g) ?? []).reduce((n, raw) => {
    const w = raw.replace(/['’]/g, ""); let runs = (w.match(/[aeiouy]+/g) ?? []).length;
    if (runs > 1 && /[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) runs--; else if (runs > 1 && /[^aeiouydt]ed$/.test(w)) runs--; else if (runs > 1 && /[^aeiouyscxzgh]es$/.test(w)) runs--;
    return n + Math.max(1, runs);
  }, 0);
}

// ---------------------------------------------------------------- puzzles
type Clue = { id: string; unlocks: string[] };
/** Clues by when they can be solved: each comes after everything that unlocks it. What goes round in a circle can never be reached. */
export function solveOrder(clues: Clue[]) {
  const ids = new Set(clues.map((c) => c.id)), need = new Map(clues.map((c) => [c.id, new Set<string>()]));
  for (const c of clues) for (const to of c.unlocks) if (ids.has(to)) need.get(to)!.add(c.id);
  const done = new Set<string>(), steps: string[][] = [];
  for (;;) { const now = clues.filter((c) => !done.has(c.id) && [...need.get(c.id)!].every((n) => done.has(n))).map((c) => c.id); if (!now.length) break; steps.push(now); now.forEach((i) => done.add(i)); }
  return { steps, stuck: clues.filter((c) => !done.has(c.id)).map((c) => c.id), edges: clues.flatMap((c) => [...new Set(c.unlocks)].filter((to) => ids.has(to)).map((to) => ({ from: c.id, to }))) };
}

// ---------------------------------------------------------------- card games
/** How many cards fall in each group, counting copies. Numbers in order, then words as first met. */
export function spread(cards: { value: string; copies: number }[]) {
  const by = new Map<string, number>(); for (const c of cards) by.set(c.value, (by.get(c.value) ?? 0) + c.copies);
  const num = (s: string) => (s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : null);
  return [...by].map(([value, count]) => ({ value, count })).sort((a, b) => { const x = num(a.value), y = num(b.value); return x !== null && y !== null ? x - y : x !== null ? -1 : y !== null ? 1 : 0; });
}
