import type { Accent } from "@/components/ui/cx";
import { tidy, uid, type Box, type Point } from "./chart";

/** An idea board: things laid out freely, and lines that are only ideas. A line that turns out to be true leaves the board and becomes a row in the links table. */
export type Card = { id: string; at: Point; w: number } & ({ t: "page"; entryId: string } | { t: "picture"; file: string; h: number } | { t: "note"; text: string; accent: Accent | null });
export type Line = { id: string; from: string; to: string; label: string };
export type Board = { cards: Card[]; lines: Line[] };
/** How tall each card turned out on screen, by id */
export type Heights = ReadonlyMap<string, number>;

export const MOST_CARDS = 2000, NARROWEST = 120, WIDEST = 960, usual = { page: 256, note: 224, picture: 320 };
export const emptyBoard = (): Board => ({ cards: [], lines: [] });
/* Every change gives back a new board and leaves the old one alone, so undo is only a matter of keeping it. */
export const addCards = (b: Board, ...cards: Card[]): Board => ({ ...b, cards: [...b.cards, ...cards].slice(0, MOST_CARDS) });
export const changeCard = (b: Board, id: string, patch: Partial<Card>): Board => ({ ...b, cards: b.cards.map((c) => (c.id === id ? ({ ...c, ...patch } as Card) : c)) });
export const moveCards = (b: Board, ids: ReadonlySet<string>, [dx, dy]: Point): Board => (dx || dy ? { ...b, cards: b.cards.map((c) => (ids.has(c.id) ? { ...c, at: tidy([c.at[0] + dx, c.at[1] + dy]) } : c)) } : b);
/** Lines go with the cards they join. */
export const removeCards = (b: Board, ids: ReadonlySet<string>): Board => ({ cards: b.cards.filter((c) => !ids.has(c.id)), lines: b.lines.filter((l) => !ids.has(l.from) && !ids.has(l.to)) });
/** What's picked up comes to the front. */
export const raiseCards = (b: Board, ids: ReadonlySet<string>): Board => { const top = b.cards.filter((c) => ids.has(c.id)); return top.length && b.cards.slice(-top.length).some((c) => !ids.has(c.id)) ? { ...b, cards: [...b.cards.filter((c) => !ids.has(c.id)), ...top] } : b; };
export const lineBetween = (b: Board, x: string, y: string) => b.lines.find((l) => (l.from === x && l.to === y) || (l.from === y && l.to === x));
export const addLine = (b: Board, from: string, to: string, label = "", id = uid()): Board => (from === to || lineBetween(b, from, to) || ![from, to].every((x) => b.cards.some((c) => c.id === x)) ? b : { ...b, lines: [...b.lines, { id, from, to, label }] });
export const changeLine = (b: Board, id: string, label: string): Board => ({ ...b, lines: b.lines.map((l) => (l.id === id ? { ...l, label } : l)) });
export const removeLine = (b: Board, id: string): Board => ({ ...b, lines: b.lines.filter((l) => l.id !== id) });
/** Copies, with the lines among them. */
export function copyCards(b: Board, ids: ReadonlySet<string>, [dx, dy]: Point): { board: Board; ids: string[] } {
  const now = new Map([...ids].map((id) => [id, uid()])), made = b.cards.filter((c) => ids.has(c.id)).map((c) => ({ ...c, id: now.get(c.id)!, at: tidy([c.at[0] + dx, c.at[1] + dy]) }));
  return { board: { cards: [...b.cards, ...made], lines: [...b.lines, ...b.lines.filter((l) => ids.has(l.from) && ids.has(l.to)).map((l) => ({ ...l, id: uid(), from: now.get(l.from)!, to: now.get(l.to)! }))] }, ids: made.map((c) => c.id) };
}
/** A note that became a page: the page takes its place and its lines. The note stays below when it says more than the page's name. */
export function noteToPage(b: Board, id: string, entry: { id: string; title: string }, height: number): Board {
  const note = b.cards.find((c) => c.id === id); if (note?.t !== "note") return b;
  const more = note.text.trim() !== "" && note.text.trim() !== entry.title.trim();
  return { ...b, cards: [...b.cards.map((c): Card => (c.id === id ? { id, t: "page", at: c.at, w: usual.page, entryId: entry.id } : c)), ...(more ? [{ ...note, id: uid(), at: tidy([note.at[0], note.at[1] + height + 16]) }] : [])] };
}

export const pagesOn = (b: Board | null | undefined) => new Set(b?.cards.flatMap((c) => (c.t === "page" ? [c.entryId] : [])));
export const filesOn = (b: Board | null | undefined) => new Set(b?.cards.flatMap((c) => (c.t === "picture" ? [c.file] : [])));
/** Everything written on it, for search */
export const wordsOnBoard = (b: Board | null | undefined) => (b ? [...b.cards.flatMap((c) => (c.t === "note" && c.text.trim() ? [c.text.trim()] : [])), ...b.lines.flatMap((l) => (l.label.trim() ? [l.label.trim()] : []))].join("\n") : "");

const GUESS = { page: 112, note: 72 };
export const boxOf = (c: Card, heights: Heights): Box => ({ x: c.at[0], y: c.at[1], w: c.w, h: c.t === "picture" ? c.h : heights.get(c.id) ?? GUESS[c.t] });
export const boxAround = (boxes: Box[]): Box | null => { if (!boxes.length) return null; const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y)); return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }; };
export const touches = (a: Box, b: Box, room = 0) => a.x < b.x + b.w + room && a.x + a.w + room > b.x && a.y < b.y + b.h + room && a.y + a.h + room > b.y;
/** The nearest place to `near` where a card this big covers nothing. */
export function freeSpot(taken: Box[], [w, h]: Point, near: Point): Point {
  const at = (x: number, y: number): Box => ({ x: near[0] - w / 2 + x, y: near[1] - h / 2 + y, w, h }), free = (b: Box) => !taken.some((t) => touches(b, t, 16)), step = 48;
  for (let ring = 0; ring < 40; ring++) for (let i = -ring; i <= ring; i++) for (const [x, y] of [[ring, i], [-ring, i], [i, ring], [i, -ring]]) { const b = at(x * step, y * step); if (free(b)) return tidy([b.x, b.y]); }
  return tidy([near[0] - w / 2, near[1] - h / 2]);
}

/** The path of a line between two cards, from edge to edge, and where its label sits. */
export function lineBetweenBoxes(a: Box, b: Box, bend = 0): { d: string; middle: Point } {
  const ca: Point = [a.x + a.w / 2, a.y + a.h / 2], cb: Point = [b.x + b.w / 2, b.y + b.h / 2], long = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) || 1, n: Point = [-(cb[1] - ca[1]) / long, (cb[0] - ca[0]) / long];
  const by = bend * 40, mid: Point = [(ca[0] + cb[0]) / 2 + n[0] * by, (ca[1] + cb[1]) / 2 + n[1] * by], from = leave(a, mid), to = leave(b, mid), centre: Point = [(from[0] + to[0]) / 2 + n[0] * by, (from[1] + to[1]) / 2 + n[1] * by], r = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  return { d: `M${r(from)}Q${r(centre)} ${r(to)}`, middle: [(from[0] + 2 * centre[0] + to[0]) / 4, (from[1] + 2 * centre[1] + to[1]) / 4] };
}
/** Where a line from the middle of a box towards `p` leaves it */
function leave(b: Box, p: Point): Point {
  const c: Point = [b.x + b.w / 2, b.y + b.h / 2], dx = p[0] - c[0], dy = p[1] - c[1]; if (!dx && !dy) return c;
  const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity, 1); return [c[0] + dx * k, c[1] + dy * k];
}

/* Moving around: `x` and `y` are where the board's own zero stands in the window */
export type View = { x: number; y: number; zoom: number };
export const CLOSEST = 2, FARTHEST = 0.1;
export const zoomed = (v: View, by: number, [px, py]: Point): View => { const zoom = Math.min(CLOSEST, Math.max(FARTHEST, v.zoom * by)), k = zoom / v.zoom; return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, zoom }; };
export const onBoard = (v: View, [px, py]: Point): Point => [(px - v.x) / v.zoom, (py - v.y) / v.zoom];
export const fitted = (all: Box | null, [w, h]: Point, room = 72): View => { if (!all) return { x: w / 2, y: h / 2, zoom: 1 }; const zoom = Math.min(1, Math.max(FARTHEST, Math.min((w - room * 2) / all.w, (h - room * 2) / all.h))); return { x: w / 2 - (all.x + all.w / 2) * zoom, y: h / 2 - (all.y + all.h / 2) * zoom, zoom }; };

type Relation = { id: string; key: string | null; name: string; inverse: string };
/** The relation a line's words already name, and which way it reads. Without one, "related to". */
export function relationFor(label: string, relations: Relation[]): { id: string; backwards: boolean; named: boolean } | null {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim(), said = plain(label).replace(/^(is|are|was|were) /, ""), usable = relations.filter((r) => r.key !== "mentions");
  if (said) for (const r of usable) { if (plain(r.name) === said) return { id: r.id, backwards: false, named: true }; if (plain(r.inverse) === said) return { id: r.id, backwards: true, named: true }; }
  const related = usable.find((r) => r.key === "related") ?? usable[0]; return related ? { id: related.id, backwards: false, named: false } : null;
}

/** Cards as text for the clipboard, so they can be pasted on another board. */
export const packed = (b: Board, ids: ReadonlySet<string>) => JSON.stringify({ cards: b.cards.filter((c) => ids.has(c.id)), lines: b.lines.filter((l) => ids.has(l.from) && ids.has(l.to)) });
/** Reads what was copied. Anything that isn't a board's own cards is left out. */
export function unpacked(text: string): Board | null {
  try {
    const found = JSON.parse(text) as Partial<Board>, num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n), str = (s: unknown): s is string => typeof s === "string";
    if (!Array.isArray(found.cards) || !Array.isArray(found.lines)) return null;
    const cards = found.cards.flatMap((c): Card[] => { const base = { id: c?.id, at: c?.at, w: c?.w }; if (!str(base.id) || !num(base.w) || !Array.isArray(base.at) || !base.at.every(num)) return [];
      return c.t === "page" && str(c.entryId) ? [{ ...base, t: "page", entryId: c.entryId }] : c.t === "picture" && str(c.file) && num(c.h) ? [{ ...base, t: "picture", file: c.file, h: c.h }] : c.t === "note" && str(c.text) ? [{ ...base, t: "note", text: c.text, accent: c.accent ?? null }] : []; }), known = new Set(cards.map((c) => c.id));
    return cards.length ? { cards, lines: found.lines.filter((l) => known.has(l?.from) && known.has(l?.to) && str(l.label)) } : null;
  } catch { return null; }
}
