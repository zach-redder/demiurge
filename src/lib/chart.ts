import { dice } from "./space";

/** A hand-made 2D map. Lengths are in the map's own units; the ground starts at 0, 0. */
export type Point = [x: number, y: number];
export const chartKinds = { world: "World", region: "Region", city: "City", interior: "Building interior", deck: "Ship deck plan" } as const;
export type ChartKind = keyof typeof chartKinds;
export const inks = {
  sea: "Deep water", shallow: "Shallow water", land: "Land", meadow: "Meadow", forest: "Forest", marsh: "Marsh", sand: "Sand", snow: "Snow", stone: "Stone", rock: "Rock", lava: "Lava", wood: "Wood", paper: "Paper", night: "Night",
  chalk: "Chalk", brass: "Brass", teal: "Teal", violet: "Violet", ember: "Ember", pale: "Pale blue", danger: "Red",
} as const;
/** One of the inks above, or a color of the owner's own, as six hex digits */
export type Ink = string;
export const textures = { none: "None", waves: "Waves", grass: "Grass", trees: "Trees", reeds: "Reeds", dunes: "Dunes", dots: "Dots", hatch: "Hatching", cracks: "Cracks", planks: "Planks", tiles: "Tiles", plates: "Metal plates" } as const;
export type Texture = keyof typeof textures;
export const lineStyles = { road: "Road", track: "Track", river: "River", border: "Border", route: "Route", wall: "Wall" } as const;
export type LineStyle = keyof typeof lineStyles;
export const chartFonts = { display: "Carved", reading: "Written", ui: "Plain" } as const;
export type ChartFont = keyof typeof chartFonts;

type Base = { id: string };
export type Area = Base & { t: "area"; points: Point[]; ink: Ink; texture: Texture; smooth: boolean; /** How ragged the edge is, 0 to 1 */ rough: number; /** How far the edge fades */ soft: number; opacity: number; edge: Ink | null; width: number; /** Water lines around it, as on old sea charts */ shore: boolean };
export type Line = Base & { t: "line"; points: Point[]; ink: Ink; style: LineStyle; smooth: boolean; rough: number; width: number; opacity: number };
export type Symbol = Base & { t: "symbol"; at: Point; /** A built-in symbol */ symbol: string; /** Or a picture of the owner's own */ file: string | null; size: number; turn: number; ink: Ink };
export type Label = Base & { t: "label"; at: Point; text: string; font: ChartFont; italic: boolean; size: number; spacing: number; turn: number; ink: Ink; /** Runs along these points instead of a straight line */ curve: Point[] | null };
export type Pin = Base & { t: "pin"; at: Point; entryId: string; named: boolean; size: number };
export type Image = Base & { t: "picture"; at: Point; w: number; h: number; turn: number; file: string; opacity: number };
export type Item = Area | Line | Symbol | Label | Pin | Image;
export type Layer = { id: string; name: string; hidden: boolean; locked: boolean; opacity: number; items: Item[] };
export type Drawing = {
  kind: ChartKind; size: Point; ground: { ink: Ink; texture: Texture; file: string | null }; grid: { on: boolean; step: number };
  scale: { on: boolean; at: Point; length: number; label: string }; compass: { on: boolean; at: Point; size: number; turn: number; label: string }; /** Bottom first */ layers: Layer[];
};

export const uid = () => crypto.randomUUID();
const layer = (name: string): Layer => ({ id: uid(), name, hidden: false, locked: false, opacity: 1, items: [] });
const starts: Record<ChartKind, { ink: Ink; texture: Texture; layers: string[]; grid?: number; scale: string }> = {
  world: { ink: "sea", texture: "waves", layers: ["Land", "Terrain", "Water", "Borders", "Routes", "Places", "Labels"], scale: "1,000 km" },
  region: { ink: "land", texture: "none", layers: ["Terrain", "Water", "Borders", "Roads", "Places", "Labels"], scale: "100 km" },
  city: { ink: "stone", texture: "none", layers: ["Ground", "Water", "Buildings", "Roads", "Walls", "Places", "Labels"], scale: "500 m" },
  interior: { ink: "night", texture: "none", layers: ["Floor", "Walls", "Furniture", "Places", "Labels"], grid: 50, scale: "5 m" },
  deck: { ink: "night", texture: "none", layers: ["Hull", "Decks", "Walls", "Fittings", "Places", "Labels"], grid: 50, scale: "10 m" },
};
export function newDrawing(kind: ChartKind): Drawing {
  const s = starts[kind];
  return { kind, size: [2000, 1400], ground: { ink: s.ink, texture: s.texture, file: null }, grid: { on: Boolean(s.grid), step: s.grid ?? 100 }, scale: { on: true, at: [80, 1320], length: 300, label: s.scale }, compass: { on: kind === "world" || kind === "region", at: [1860, 1260], size: 120, turn: 0, label: "N" }, layers: s.layers.map(layer) };
}
/** The first layer whose usual contents fit what is about to be drawn. */
export function layerFor(d: Drawing, t: Item["t"], style?: string): string | null {
  const wants = t === "label" ? /label/i : t === "pin" || t === "symbol" ? (t === "symbol" ? /place|furnit|fitting|symbol/i : /place|pin/i) : t === "line" ? (style === "river" ? /water|river/i : style === "border" ? /border/i : style === "wall" ? /wall/i : /road|route/i) : style === "sea" || style === "shallow" ? /water/i : /land|terrain|ground|floor|hull|deck/i;
  const open = d.layers.filter((l) => !l.locked && !l.hidden);
  return (open.find((l) => wants.test(l.name)) ?? open.at(-1))?.id ?? null;
}

/* Shapes */
const n = (x: number) => Math.round(x * 10) / 10;
export const tidy = (p: Point): Point => [n(p[0]), n(p[1])];
const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Drops points a freehand line doesn't need. Works without recursion, so a very long stroke is safe. */
export function simplify(points: Point[], slack: number): Point[] {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]), todo: [number, number][] = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!, [ax, ay] = points[a], [bx, by] = points[b], long = Math.hypot(bx - ax, by - ay);
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const [x, y] = points[i], d = long ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long : Math.hypot(x - ax, y - ay); if (d > far) { far = d; at = i; } }
    if (far > slack && at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}
/** Ragged like a coast. The same item is always ragged in the same way. */
export function roughen(points: Point[], amount: number, seed: string, closed: boolean): Point[] {
  if (!amount || points.length < 2) return points;
  const roll = dice(seed), out: Point[] = [], ends = closed ? points.length : points.length - 1;
  const split = (a: Point, b: Point, depth: number) => {
    const long = gap(a, b);
    if (depth === 0 || long < 8) return;
    const off = (roll() - 0.5) * long * 0.5 * amount, mid: Point = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / long) * off, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / long) * off];
    split(a, mid, depth - 1); out.push(mid); split(mid, b, depth - 1);
  };
  for (let i = 0; i < ends; i++) { out.push(points[i]); split(points[i], points[(i + 1) % points.length], 4); }
  if (!closed) out.push(points.at(-1)!);
  return out;
}
/** An SVG path through every point. */
export function pathOf(points: Point[], { closed = false, smooth = false }: { closed?: boolean; smooth?: boolean } = {}): string {
  if (!points.length) return "";
  const f = (p: Point) => `${n(p[0])} ${n(p[1])}`, last = points.length - 1;
  if (!smooth || points.length < 3) return `M${points.map(f).join("L")}${closed ? "Z" : ""}`;
  const at = (i: number) => (closed ? points[(i + points.length) % points.length] : points[Math.min(Math.max(i, 0), last)]);
  let d = `M${f(points[0])}`;
  for (let i = 0; i < (closed ? points.length : last); i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${f([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${f([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${f(c)}`; }
  return d + (closed ? "Z" : "");
}
export const shapeOf = (i: Area | Line) => pathOf(roughen(i.points, i.rough, i.id, i.t === "area"), { closed: i.t === "area", smooth: i.smooth });
/** Letters must never hang upside down, so a curve that runs leftward is read from its other end. */
export const readable = (points: Point[]) => (points.length > 1 && points.at(-1)![0] < points[0][0] ? [...points].reverse() : points);

export type Box = { x: number; y: number; w: number; h: number };
export function boxOf(points: Point[]): Box { let [x, y, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of points) { x = Math.min(x, p[0]); y = Math.min(y, p[1]); x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]); } return { x, y, w: x2 - x, h: y2 - y }; }
const turned = (at: Point, w: number, h: number, turn: number): Point[] => { const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [at[0] + x * c - y * s, at[1] + x * s + y * c]); };
/** The room an item takes up. Letters are measured roughly, which is enough to pick them up by. */
export function bounds(i: Item): Box {
  switch (i.t) {
    case "area": case "line": return boxOf(i.points);
    case "label": { if (i.curve?.length) { const b = boxOf(i.curve), m = i.size; return { x: b.x - m / 2, y: b.y - m, w: b.w + m, h: b.h + m * 1.5 }; } const lines = i.text.split("\n"); return boxOf(turned(i.at, Math.max(1, ...lines.map((l) => l.length)) * (i.size * 0.6 + i.spacing), lines.length * i.size * 1.2, i.turn)); }
    case "symbol": return boxOf(turned(i.at, i.size, i.size, i.turn));
    case "pin": return { x: i.at[0] - i.size / 2, y: i.at[1] - i.size, w: i.size, h: i.size };
    case "picture": return boxOf(turned(i.at, i.w, i.h, i.turn));
  }
}
export function around(items: Item[]): Box | null { return items.length ? boxOf(items.map(bounds).flatMap((b): Point[] => [[b.x, b.y], [b.x + b.w, b.y + b.h]])) : null; }

/** Puts an item through a change of place, size or both, given where one point ends up. */
function through(i: Item, move: (p: Point) => Point, grow: Point): Item {
  const to = (p: Point) => tidy(move(p)), size = Math.sqrt(Math.abs(grow[0] * grow[1])) || 0.01;
  switch (i.t) {
    case "area": case "line": return { ...i, points: i.points.map(to) };
    case "label": return { ...i, at: to(i.at), size: n(Math.max(4, i.size * size)), spacing: n(i.spacing * size), curve: i.curve?.map(to) ?? null };
    case "symbol": return { ...i, at: to(i.at), size: n(Math.max(4, i.size * size)) };
    case "pin": return { ...i, at: to(i.at) };
    case "picture": return { ...i, at: to(i.at), w: n(Math.max(4, i.w * Math.abs(grow[0]))), h: n(Math.max(4, i.h * Math.abs(grow[1]))) };
  }
}
export const moved = (i: Item, dx: number, dy: number) => through(i, ([x, y]) => [x + dx, y + dy], [1, 1]);
export const resized = (i: Item, a: Box, b: Box) => { const sx = a.w ? b.w / a.w : 1, sy = a.h ? b.h / a.h : 1; return through(i, ([x, y]) => [b.x + (x - a.x) * sx, b.y + (y - a.y) * sy], [sx, sy]); };
export function rotated(i: Item, by: number, [cx, cy]: Point): Item {
  const a = (by * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), out = through(i, ([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c], [1, 1]);
  return "turn" in out ? { ...out, turn: n((((out.turn + by) % 360) + 360) % 360) } : out;
}

/* Changing a drawing. Every function gives back a new one and leaves the old alone, so undo is only a matter of keeping it. */
export const itemsIn = (d: Drawing) => d.layers.flatMap((l) => l.items);
export const layerOf = (d: Drawing, itemId: string) => d.layers.find((l) => l.items.some((i) => i.id === itemId));
const each = (d: Drawing, f: (l: Layer) => Layer): Drawing => ({ ...d, layers: d.layers.map(f) });
export const addItems = (d: Drawing, layerId: string, items: Item[]) => each(d, (l) => (l.id === layerId ? { ...l, items: [...l.items, ...items] } : l));
export const changeItems = (d: Drawing, ids: ReadonlySet<string>, f: (i: Item) => Item) => each(d, (l) => (l.items.some((i) => ids.has(i.id)) ? { ...l, items: l.items.map((i) => (ids.has(i.id) ? f(i) : i)) } : l));
export const removeItems = (d: Drawing, ids: ReadonlySet<string>) => each(d, (l) => (l.items.some((i) => ids.has(i.id)) ? { ...l, items: l.items.filter((i) => !ids.has(i.id)) } : l));
export const changeLayer = (d: Drawing, id: string, patch: Partial<Layer>) => each(d, (l) => (l.id === id ? { ...l, ...patch } : l));
export const addLayer = (d: Drawing, name: string): [Drawing, string] => { const l = layer(name); return [{ ...d, layers: [...d.layers, l] }, l.id]; };
export const removeLayer = (d: Drawing, id: string): Drawing => ({ ...d, layers: d.layers.filter((l) => l.id !== id) });
function shifted<T extends { id: string }>(list: T[], ids: ReadonlySet<string>, by: 1 | -1): T[] {
  const out = [...list], from = by > 0 ? out.length - 2 : 1;
  for (let i = from; i >= 0 && i < out.length; i -= by) if (ids.has(out[i].id) && !ids.has(out[i + by]?.id)) [out[i], out[i + by]] = [out[i + by], out[i]];
  return out;
}
export const shiftLayer = (d: Drawing, id: string, by: 1 | -1): Drawing => ({ ...d, layers: shifted(d.layers, new Set([id]), by) });
export const shiftItems = (d: Drawing, ids: ReadonlySet<string>, by: 1 | -1) => each(d, (l) => (l.items.some((i) => ids.has(i.id)) ? { ...l, items: shifted(l.items, ids, by) } : l));
export function moveToLayer(d: Drawing, ids: ReadonlySet<string>, layerId: string) { const going = itemsIn(d).filter((i) => ids.has(i.id)); return addItems(removeItems(d, ids), layerId, going); }
export const copyOf = (i: Item, by = 40): Item => ({ ...moved(i, by, by), id: uid() });

/** Which pages the pins stand for, and which files the drawing uses. */
export const pinsIn = (d: Drawing | null | undefined) => new Set(d ? itemsIn(d).flatMap((i) => (i.t === "pin" ? [i.entryId] : [])) : []);
export const filesIn = (d: Drawing | null | undefined) => new Set(d ? [...(d.ground.file ? [d.ground.file] : []), ...itemsIn(d).flatMap((i) => (i.t === "picture" ? [i.file] : i.t === "symbol" && i.file ? [i.file] : []))] : []);
export const wordsOn = (d: Drawing | null | undefined) => (d ? itemsIn(d).flatMap((i) => (i.t === "label" ? [i.text] : [])).join(" ") : "");

/** Steps back and forward through a drawing. Changes with the same `run` in a row, such as a drag, are one step. */
export type Past<T = Drawing> = { now: T; back: T[]; ahead: T[]; run: string | null };
const STEPS = 300;
export const pastOf = <T,>(now: T): Past<T> => ({ now, back: [], ahead: [], run: null });
export const step = <T,>(p: Past<T>, next: T, run: string | null = null): Past<T> => (next === p.now ? p : { now: next, back: run && run === p.run ? p.back : [...p.back.slice(-STEPS + 1), p.now], ahead: [], run });
export const undo = <T,>(p: Past<T>): Past<T> => (p.back.length ? { now: p.back.at(-1)!, back: p.back.slice(0, -1), ahead: [p.now, ...p.ahead], run: null } : p);
export const redo = <T,>(p: Past<T>): Past<T> => (p.ahead.length ? { now: p.ahead[0], back: [...p.back, p.now], ahead: p.ahead.slice(1), run: null } : p);
