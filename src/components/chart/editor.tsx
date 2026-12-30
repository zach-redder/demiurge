"use client";

import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowLeftIcon, CaretDownIcon, CaretUpIcon, CopySimpleIcon, CornersOutIcon, CursorIcon, DownloadSimpleIcon, HandIcon, ImageIcon, MapPinIcon, MinusIcon, PathIcon, PlusIcon, PolygonIcon, SlidersHorizontalIcon, StampIcon, TextTIcon, TrashIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent as Press } from "react";
import { createPortal } from "react-dom";
import { NumberField } from "@/components/map/parts";
import { Button, IconButton } from "@/components/ui/button";
import { Callout } from "@/components/ui/content";
import { cx } from "@/components/ui/cx";
import { SaveIndicator } from "@/components/ui/feedback";
import { Field } from "@/components/ui/inputs";
import { Tooltip } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { wide } from "@/components/ui/wide";
import { useShell, type Brief } from "@/components/world/context";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { getBrief } from "@/components/world/use-brief";
import { call, fileUrl } from "@/lib/api";
import { Autosaver, dropDraft, readDraft, type Draft, type SaveStatus } from "@/lib/autosave";
import { addItems, around, bounds, changeItems, copyOf, filesIn, itemsIn, layerFor, layerOf, moved, moveToLayer, pastOf, pathOf, redo, removeItems, resized, rotated, shiftItems, simplify, step, tidy, uid, undo, type Area, type Box, type ChartKind, type Drawing, type Item, type Label, type Line, type Pin, type Point, type Symbol } from "@/lib/chart";
import { areaLooks, lineLooks } from "@/lib/chart-symbols";
import type { ChartData } from "@/server/world/chart";
import { ChartArt } from "./art";
import { useCamera } from "./camera";
import { ExportMap } from "./export-map";
import { LayersPanel, LookPanel, MapPanel } from "./panels";
import { StartMap } from "./start";
import { usePinLooks } from "./viewer";

type Tool = "select" | "hand" | "area" | "line" | "symbol" | "label" | "pin" | "picture";
const tools: { value: Tool; label: string; keys: string; Glyph: typeof CursorIcon; hint: string }[] = [
  { value: "select", label: "Select", keys: "V", Glyph: CursorIcon, hint: "" },
  { value: "hand", label: "Move around", keys: "H", Glyph: HandIcon, hint: "Drag to move around. The mouse wheel zooms." },
  { value: "area", label: "Area", keys: "A", Glyph: PolygonIcon, hint: "Click corner by corner, or drag to draw freely. Click the first corner or press Enter to finish." },
  { value: "line", label: "Line", keys: "L", Glyph: PathIcon, hint: "Click point by point, or drag to draw freely. Double-click or press Enter to finish." },
  { value: "symbol", label: "Symbol", keys: "S", Glyph: StampIcon, hint: "Click where it goes. Click again for another." },
  { value: "label", label: "Label", keys: "T", Glyph: TextTIcon, hint: "Click where the words go, or drag to draw the curve they follow." },
  { value: "pin", label: "Pin a page", keys: "P", Glyph: MapPinIcon, hint: "Click where the page belongs." },
  { value: "picture", label: "Picture", keys: "I", Glyph: ImageIcon, hint: "" },
];
type Brushes = { area: Area; line: Line; symbol: Symbol; label: Label; pin: Pin };
function brushesFor(kind: ChartKind): Brushes {
  const { label: _, for: __, ...area } = areaLooks.find((l) => l.for.includes(kind))!, { label: ___, for: ____, ...line } = lineLooks.find((l) => l.for.includes(kind))!, inside = kind === "interior" || kind === "deck";
  return {
    area: { id: "", t: "area", points: [], opacity: 1, width: 3, ...area }, line: { id: "", t: "line", points: [], opacity: 1, ...line }, symbol: { id: "", t: "symbol", at: [0, 0], symbol: inside ? "door" : "city", file: null, size: inside ? 50 : 56, turn: 0, ink: "chalk" },
    label: { id: "", t: "label", at: [0, 0], text: "Label", font: "display", italic: false, size: 40, spacing: 2, turn: 0, ink: "chalk", curve: null }, pin: { id: "", t: "pin", at: [0, 0], entryId: "", named: true, size: 44 },
  };
}
const pointsOf = (i: Item) => (i.t === "area" || i.t === "line" ? i.points : i.t === "label" ? i.curve : null);
const withPoints = (i: Item, points: Point[]): Item => (i.t === "area" || i.t === "line" ? { ...i, points } : i.t === "label" ? { ...i, curve: points } : i);
const enough = (i: Item) => (i.t === "area" ? 3 : 2);

const corners = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Corner = (typeof corners)[number];
const spotOf = (c: Corner, b: Box): Point => [c.includes("w") ? b.x : c.includes("e") ? b.x + b.w : b.x + b.w / 2, c.includes("n") ? b.y : c.includes("s") ? b.y + b.h : b.y + b.h / 2];
/** The new box when one handle is pulled to `p`. The opposite side stays where it is. */
function pulled(b: Box, c: Corner, p: Point, keep: boolean): Box {
  let [l, t, r, m] = [b.x, b.y, b.x + b.w, b.y + b.h];
  if (c.includes("w")) l = Math.min(p[0], r - 2); if (c.includes("e")) r = Math.max(p[0], l + 2); if (c.includes("n")) t = Math.min(p[1], m - 2); if (c.includes("s")) m = Math.max(p[1], t + 2);
  if (keep && b.w && b.h) {
    const k = c.length === 2 ? Math.max((r - l) / b.w, (m - t) / b.h) : c === "n" || c === "s" ? (m - t) / b.h : (r - l) / b.w, w = b.w * k, h = b.h * k;
    if (c.includes("w")) l = r - w; else if (c.includes("e")) r = l + w; else { l = b.x + b.w / 2 - w / 2; r = l + w; }
    if (c.includes("n")) t = m - h; else if (c.includes("s")) m = t + h; else { t = b.y + b.h / 2 - h / 2; m = t + h; }
  }
  return { x: l, y: t, w: r - l, h: m - t };
}
type Gesture = { from: Drawing; run: string; start: Point; went: boolean } & (
  | { kind: "move"; ids: ReadonlySet<string>; /** Chosen already when pressed: a plain click then keeps only this one */ only: string | null } | { kind: "size"; corner: Corner; box: Box; ids: ReadonlySet<string>; keep: boolean } | { kind: "turn"; box: Box; ids: ReadonlySet<string> }
  | { kind: "point"; id: string; n: number } | { kind: "catch"; add: ReadonlySet<string> } | { kind: "pan"; last: Point } | { kind: "stroke"; points: Point[] });

/** Copied things stay at hand between maps. */
let clipboard: Item[] = [];
const store = { getItem: (k: string) => localStorage.getItem(k), setItem: (k: string, v: string) => localStorage.setItem(k, v), removeItem: (k: string) => localStorage.removeItem(k) };
const typing = (e: KeyboardEvent) => e.target instanceof Element && Boolean(e.target.closest("textarea, select, [contenteditable=true], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox], input:not([type=range]):not([type=checkbox]):not([type=color])"));

export function ChartEditor({ data }: { data: ChartData }) {
  const { slot } = useShell(), [status, setStatus] = useState<SaveStatus>("saved"), [draft, setDraft] = useState<Draft | null>(() => { const d = readDraft(store, data.id); return d && d.version !== data.version ? d : null; });
  const [saver] = useState(() => new Autosaver({ id: data.id, version: data.version, store, delay: 1200, onStatus: setStatus }));
  const [start] = useState(() => { const d = readDraft(store, data.id); return d && d.version === data.version ? d : null; });
  const [opened, setOpened] = useState<{ drawing: Drawing | null; round: number }>({ drawing: start?.patch.drawing ?? data.drawing, round: 0 });
  const begin = useEffectEvent(() => { if (start && !saver.unsaved && saver.version === start.version) saver.change(start.patch, start.links); });
  useEffect(() => { begin(); }, []);
  /** Coming back to this screen, or finding it changed in another tab. */
  const sync = useEffectEvent(async () => { if (saver.unsaved || saver.status !== "saved") return; const now = await call<ChartData>(`/api/chart/${data.id}`).catch(() => null); if (now && now.version > saver.version && !saver.unsaved) { saver.reset(now.version); setOpened((o) => ({ drawing: now.drawing, round: o.round + 1 })); } });
  useEffect(() => {
    queueMicrotask(() => void sync());
    const hide = () => { if (document.visibilityState === "hidden") void saver.flush(true); else void sync(); }, leave = (e: BeforeUnloadEvent) => { if (saver.unsaved) { void saver.flush(true); e.preventDefault(); } };
    document.addEventListener("visibilitychange", hide); window.addEventListener("beforeunload", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("beforeunload", leave); saver.close(); };
  }, [saver]);
  const save = useCallback((drawing: Drawing) => saver.change({ drawing }), [saver]);
  const trouble = status === "conflict" ? { title: "This map changed somewhere else", text: "What you drew here isn’t saved yet. Whichever you choose, the other version stays in the history.", keep: "Save mine on top" } : status === "gone" ? { title: "This map is in the trash", text: "What you drew is kept on this computer. Restore the page, then save again.", keep: "Save again" } : status === "refused" ? { title: "The last change wasn’t accepted", text: "The server couldn’t read it, so it’s kept on this computer. Undo your last change and it will be saved.", keep: null } : null;
  return (
    <main className="relative">
      <h1 className="sr-only">Edit {data.title || "Untitled map"}</h1>
      {slot && createPortal(<SaveIndicator state={status === "conflict" || status === "gone" || status === "refused" ? "stopped" : status} />, slot)}
      {(trouble || draft) && <div className="absolute inset-x-0 top-0 z-20 mx-auto max-w-palette p-4">
        {trouble ? <div role="alert"><Callout accent="ember" icon="swap" title={trouble.title}><p>{trouble.text}</p>{trouble.keep && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" look="primary" onClick={() => void saver.keepMine()}>{trouble.keep}</Button>{status === "conflict" && <Button size="sm" onClick={() => { saver.reset(saver.version); window.location.reload(); }}>Use the other version</Button>}</div>}</Callout></div>
          : draft && <Callout accent="brass" icon="clock" title="There’s unsaved work from last time"><p>This computer kept changes that never reached the server, and the map has changed since.</p><div className="mt-3 flex gap-2"><Button size="sm" look="primary" onClick={() => { saver.change(draft.patch, draft.links); if (draft.patch.drawing) setOpened((o) => ({ drawing: draft.patch.drawing!, round: o.round + 1 })); setDraft(null); }}>Bring them back</Button><Button size="sm" look="quiet" onClick={() => { dropDraft(store, data.id); setDraft(null); }}>Discard</Button></div></Callout>}
      </div>}
      {opened.drawing ? <Board key={opened.round} id={data.id} title={data.title} first={opened.drawing} pages={data.pages} onChange={save} /> : <StartMap id={data.id} onStart={(d) => { save(d); setOpened((o) => ({ drawing: d, round: o.round + 1 })); }} />}
    </main>
  );
}

/** What can be chosen now, what is, and the room it takes up. Things on hidden or locked layers stay out of reach. */
function useChosen(d: Drawing, sel: ReadonlySet<string>) {
  const { all, files } = useMemo(() => ({ all: new Map(d.layers.flatMap((l) => (l.hidden || l.locked ? [] : l.items.map((i) => [i.id, i] as const)))), files: [...filesIn(d)] }), [d]);
  const { chosen, box } = useMemo(() => { const list = [...sel].flatMap((x) => all.get(x) ?? []); return { chosen: list, box: around(list) }; }, [sel, all]);
  return { all, files, chosen, box, one: chosen.length === 1 ? chosen[0] : null };
}

function Board({ id, title, first, pages, onChange }: { id: string; title: string; first: Drawing; pages: Brief[]; onChange: (d: Drawing) => void }) {
  const toast = useToast(), [svg, setSvg] = useState<SVGSVGElement | null>(null), [past, setPast] = useState(() => pastOf(first)), d = past.now, cam = useCamera(d.size, svg, { room: 24, wheel: "always" });
  const [tool, setTool] = useState<Tool>("select"), [brushes, setBrushes] = useState(() => brushesFor(first.kind)), [sel, setSel] = useState<ReadonlySet<string>>(new Set()), [bending, setBending] = useState(false), [corner, setCorner] = useState<number | null>(null);
  const [draft, setDraft] = useState<Point[]>([]), [free, setFree] = useState<Point[]>([]), [over, setOver] = useState<Point | null>(null), [net, setNet] = useState<Box | null>(null), [held, setHeld] = useState(false);
  const [known, setKnown] = useState(pages), pins = usePinLooks(known);
  const [layer, setLayer] = useState<string | null>(null), [snap, setSnap] = useState(first.kind === "interior" || first.kind === "deck"), [panel, setPanel] = useState<"look" | "layers" | "map" | null>(() => (wide("--breakpoint-md") ? "look" : null));
  const [asking, setAsking] = useState<{ what: "pin"; at: Point } | { what: "repin" } | { what: "picture" } | { what: "ground" } | { what: "export" } | null>(null);
  const gesture = useRef<Gesture | null>(null), fingers = useRef(new Map<number, Point>()), lastRun = useRef({ key: "", n: 0, at: 0 }), lastTap = useRef(0), written = useRef(first);

  useEffect(() => { if (past.now !== written.current) { written.current = past.now; onChange(past.now); } }, [past.now, onChange]);

  /* Changing the map */
  const apply = (f: (d: Drawing) => Drawing, run: string | null = null) => setPast((p) => step(p, f(p.now), run));
  /** Changes with the same key in quick succession, such as pulling a slider, are one step to undo. */
  const change = (f: (d: Drawing) => Drawing, key?: string) => {
    if (!key) return apply(f);
    const last = lastRun.current, now = Date.now(); lastRun.current = { key, n: last.key === key && now - last.at < 800 ? last.n : last.n + 1, at: now }; apply(f, `${key}:${lastRun.current.n}`);
  };
  const { all, chosen, one, box, files } = useChosen(d, sel);
  const drawing = tool === "area" || tool === "line" || tool === "symbol" || tool === "label" || tool === "pin", bendable = one && pointsOf(one), showPoints = bending && bendable ? bendable : null;
  const choose = (ids: Iterable<string>) => { setSel(new Set(ids)); setBending(false); setCorner(null); };
  const pick = (t: Tool) => { if (t === "picture") { setAsking({ what: "picture" }); return; } setTool(t); setDraft([]); setFree([]); setOver(null); if (t !== "select" && t !== "hand") { choose([]); if (panel) setPanel("look"); } };
  const grid = (p: Point): Point => (snap ? [Math.round(p[0] / d.grid.step) * d.grid.step, Math.round(p[1] / d.grid.step) * d.grid.step] : tidy(p));
  const put = (i: Item, select: boolean, style?: string) => {
    const to = layer && d.layers.some((l) => l.id === layer && !l.locked && !l.hidden) ? layer : layerFor(d, i.t, style ?? (i.t === "area" ? i.ink : i.t === "line" ? i.style : undefined));
    if (!to) { toast({ title: "Every layer is locked or hidden", description: "Unlock one in the Layers panel to draw on it.", error: true }); return false; }
    apply((x) => addItems(x, to, [i])); if (select) { setTool("select"); choose([i.id]); if (panel) setPanel("look"); } return true;
  };
  const finish = (points: Point[]) => {
    const kind = tool === "area" ? "area" : "line", least = kind === "area" ? 3 : 2; setDraft([]); setFree([]); setOver(null);
    if (points.length < least) return;
    put({ ...brushes[kind], id: uid(), points: points.slice(0, 5000).map(tidy) } as Item, false);
  };
  const write = (at: Point, curve: Point[] | null) => { if (put({ ...brushes.label, id: uid(), at: tidy(at), curve }, true)) { setPanel("look"); window.setTimeout(() => document.querySelector<HTMLInputElement>("[data-words]")?.select(), 60); } };
  const place = (at: Point) => {
    if (tool === "symbol") put({ ...brushes.symbol, id: uid(), at: grid(at) }, false); else if (tool === "pin") setAsking({ what: "pin", at: tidy(at) }); else if (tool === "label") write(at, null);
    else if (tool === "area") { const r = Math.min(...d.size) / 8; put({ ...brushes.area, id: uid(), points: ([[-r, -r], [r, -r], [r, r], [-r, r]] as Point[]).map(([x, y]) => grid([at[0] + x, at[1] + y])) }, true); } else if (tool === "line") { const r = d.size[0] / 8; put({ ...brushes.line, id: uid(), points: ([[-r, 0], [0, 0], [r, 0]] as Point[]).map(([x, y]) => grid([at[0] + x, at[1] + y])) }, true); }
  };
  const drop = () => { if (corner !== null && one && showPoints && showPoints.length > enough(one)) { const n = corner; apply((x) => changeItems(x, sel, (i) => withPoints(i, pointsOf(i)!.filter((_, k) => k !== n)))); setCorner(null); return; } if (chosen.length) { const ids = new Set(chosen.map((i) => i.id)); apply((x) => removeItems(x, ids)); choose([]); } };
  const paste = (list: Item[], by: number) => {
    if (!list.length) return; const made = list.map((i) => ({ i, copy: copyOf(i, by) }));
    apply((x) => made.reduce((y, { i, copy }) => { const to = layerOf(x, i.id); return addItems(y, to && !to.locked && !to.hidden ? to.id : (layerFor(x, i.t) ?? x.layers[0].id), [copy]); }, x)); setTool("select"); choose(made.map((m) => m.copy.id));
  };
  const learn = async (entryId: string) => { const b = await getBrief(entryId); if (b) setKnown((k) => [...k.filter((x) => x.id !== b.id), b]); };

  /* The pointer */
  const reach = 14 / cam.zoom;
  const down = (e: Press<SVGSVGElement>) => {
    if (e.button === 2) return;
    e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size > 1) { const g = gesture.current; if (g?.went && g.kind !== "pan" && g.kind !== "catch" && g.kind !== "stroke") apply(() => g.from, g.run); gesture.current = null; setFree([]); setNet(null); return; }
    const p = cam.toMap(e), base = { from: d, run: uid(), start: p, went: false }, hit = e.target instanceof Element ? e.target : null;
    if (e.button === 1 || tool === "hand" || held) { gesture.current = { ...base, kind: "pan", last: [e.clientX, e.clientY] }; return; }
    if (tool === "area" || tool === "line" || tool === "label") { gesture.current = { ...base, kind: "stroke", points: [p] }; return; }
    if (tool !== "select") return place(p);
    const at = hit?.closest("[data-point]")?.getAttribute("data-point"), between = hit?.closest("[data-between]")?.getAttribute("data-between"), grip = hit?.closest("[data-corner]")?.getAttribute("data-corner"), itemId = hit?.closest("[data-id]")?.getAttribute("data-id");
    if (at && one) { setCorner(Number(at)); gesture.current = { ...base, kind: "point", id: one.id, n: Number(at) }; return; }
    if (between && one && showPoints) { const n = Number(between) + 1, points = [...showPoints.slice(0, n), tidy(p), ...showPoints.slice(n)], from = changeItems(d, sel, (i) => withPoints(i, points)); apply(() => from, base.run); setCorner(n); gesture.current = { ...base, from, kind: "point", id: one.id, n }; return; }
    if (grip && box) { gesture.current = grip === "turn" ? { ...base, kind: "turn", box, ids: sel } : { ...base, kind: "size", corner: grip as Corner, box, ids: sel, keep: chosen.some((i) => i.t !== "area" && i.t !== "line") }; return; }
    if (itemId && all.has(itemId)) {
      if (e.shiftKey) { const next = new Set(sel); if (next.has(itemId)) next.delete(itemId); else next.add(itemId); choose(next); return; }
      const already = sel.has(itemId), ids = already ? sel : new Set([itemId]); if (!already) { choose(ids); if (panel) setPanel("look"); }
      gesture.current = { ...base, kind: "move", ids, only: already && sel.size > 1 ? itemId : null }; return;
    }
    if (!e.shiftKey) choose([]);
    gesture.current = { ...base, kind: "catch", add: e.shiftKey ? sel : new Set() };
  };
  const move = (e: Press<SVGSVGElement>) => {
    const p = cam.toMap(e);
    if (draft.length && !gesture.current) setOver(grid(p));
    const last = fingers.current.get(e.pointerId); if (!last) return;
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()], before = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
      const [c, f] = [...fingers.current.values()], to = [(c[0] + f[0]) / 2, (c[1] + f[1]) / 2]; cam.pan(to[0] - mid[0], to[1] - mid[1]); if (before) cam.zoomAt(Math.hypot(c[0] - f[0], c[1] - f[1]) / before, cam.inside({ clientX: to[0], clientY: to[1] })); return;
    }
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const g = gesture.current; if (!g) return;
    // A hand is never quite still, so a press only becomes a drag after a few pixels.
    if (!g.went && Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) * cam.zoom < 4) return;
    g.went = true;
    const dx = p[0] - g.start[0], dy = p[1] - g.start[1];
    switch (g.kind) {
      case "pan": cam.pan(e.clientX - g.last[0], e.clientY - g.last[1]); g.last = [e.clientX, e.clientY]; break;
      case "stroke": for (const x of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) g.points.push(cam.toMap(x)); setFree([...g.points]); break;
      case "move": { const [mx, my] = snap ? grid([dx, dy]) : e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy]; apply(() => changeItems(g.from, g.ids, (i) => moved(i, mx, my)), g.run); break; }
      case "size": { const to = pulled(g.box, g.corner, grid(p), g.keep || e.shiftKey); apply(() => changeItems(g.from, g.ids, (i) => resized(i, g.box, to)), g.run); break; }
      case "turn": { const c: Point = [g.box.x + g.box.w / 2, g.box.y + g.box.h / 2], a = (q: Point) => (Math.atan2(q[1] - c[1], q[0] - c[0]) * 180) / Math.PI; let by = a(p) - a(g.start); if (e.shiftKey) by = Math.round(by / 15) * 15; apply(() => changeItems(g.from, g.ids, (i) => rotated(i, by, c)), g.run); break; }
      case "point": apply(() => changeItems(g.from, new Set([g.id]), (i) => withPoints(i, pointsOf(i)!.map((q, n) => (n === g.n ? grid(p) : q)))), g.run); break;
      case "catch": setNet({ x: Math.min(p[0], g.start[0]), y: Math.min(p[1], g.start[1]), w: Math.abs(dx), h: Math.abs(dy) }); break;
    }
  };
  const up = (e: Press<SVGSVGElement>) => {
    fingers.current.delete(e.pointerId); const g = gesture.current; gesture.current = null; if (!g || e.type === "pointercancel") { setFree([]); setNet(null); return; }
    const p = cam.toMap(e);
    if (g.kind === "move" && !g.went && g.only) choose([g.only]);
    if (g.kind === "catch") { if (net) choose([...g.add, ...[...all.values()].filter((i) => { const b = bounds(i); return b.x < net.x + net.w && b.x + b.w > net.x && b.y < net.y + net.h && b.y + b.h > net.y; }).map((i) => i.id)]); setNet(null); }
    if (g.kind !== "stroke") return;
    if (tool === "label") { setFree([]); if (g.went) { const curve = simplify(g.points, 6 / cam.zoom).slice(0, 40).map(tidy); write(curve[Math.floor(curve.length / 2)], curve.length > 1 ? curve : null); } else write(p, null); return; }
    if (g.went) { const points = simplify(g.points, 1.5 / cam.zoom); setFree([]); if (draft.length) setDraft([...draft, ...points.map(tidy)]); else finish(points); return; }
    const now = e.timeStamp, twice = now - lastTap.current < 350, first = draft[0], near = (q: Point | undefined) => Boolean(q) && Math.hypot(q![0] - p[0], q![1] - p[1]) < reach; lastTap.current = now;
    if (draft.length && ((tool === "area" && draft.length > 2 && near(first)) || (twice && near(draft.at(-1))))) finish(draft); else { setDraft([...draft, grid(p)]); setOver(grid(p)); }
  };

  /* The keyboard */
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.type === "keyup") { if (e.code === "Space") setHeld(false); return; }
    if (typing(e) || asking || e.defaultPrevented) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), here = e.target === svg || e.target === document.body, done = () => e.preventDefault();
    if (c && k === "z") { done(); setPast(e.shiftKey ? redo : undo); return; } if (c && k === "y") { done(); setPast(redo); return; }
    if (c && k === "a" && here) { done(); setTool("select"); choose(all.keys()); return; }
    if (c && (k === "c" || k === "x") && chosen.length) { done(); clipboard = chosen; if (k === "x") drop(); return; }
    if (c && k === "v" && clipboard.length) { done(); paste(clipboard, 30); return; } if (c && k === "d" && chosen.length) { done(); paste(chosen, 30); return; }
    if (c || e.altKey) return;
    if (k === "delete" || k === "backspace") { if (draft.length) setDraft(draft.slice(0, -1)); else drop(); done(); return; }
    if (k === "escape") { if (draft.length) { setDraft([]); setOver(null); } else if (bending) { setBending(false); setCorner(null); } else if (tool !== "select") pick("select"); else choose([]); return; }
    if (k === "[" || k === "]") { if (chosen.length) apply((x) => shiftItems(x, new Set(chosen.map((i) => i.id)), k === "]" ? 1 : -1)); return; }
    if (k === "+" || k === "=") return cam.zoomAt(1.25); if (k === "-") return cam.zoomAt(0.8); if (k === "0") return cam.fit();
    if (here) {
      if (k === "enter") { done(); if (draft.length) finish(draft); else if (drawing) place(cam.middle); else if (bendable) setBending(!bending); return; }
      if (e.code === "Space") { done(); setHeld(true); return; }
      const way = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, Point>)[k];
      if (way) { done(); if (chosen.length) { const far = snap ? d.grid.step : e.shiftKey ? 10 : 1, ids = new Set(chosen.map((i) => i.id)); change((x) => changeItems(x, ids, (i) => moved(i, way[0] * far, way[1] * far)), `nudge-${[...ids].join()}`); } else cam.pan(-way[0] * 60, -way[1] * 60); return; }
    }
    if (!e.shiftKey) { const t = tools.find((x) => x.keys.toLowerCase() === k); if (t) { done(); pick(t.value); } }
  });
  useEffect(() => { const on = (e: KeyboardEvent) => key(e); window.addEventListener("keydown", on); window.addEventListener("keyup", on); return () => { window.removeEventListener("keydown", on); window.removeEventListener("keyup", on); }; }, []);

  /* The side panel */
  const same = chosen.length > 0 && chosen.every((i) => i.t === chosen[0].t), px = 1 / cam.zoom, float = "pointer-events-auto rounded-card border bg-panel shadow-overlay", mine = chosen.length ? layerOf(d, chosen[0].id) : undefined, hint = tools.find((t) => t.value === tool)!.hint;
  const edit = (patch: Partial<Item>) => { const ids = new Set(chosen.map((i) => i.id)); change((x) => changeItems(x, ids, (i) => ({ ...i, ...patch }) as Item), `${Object.keys(patch).join()}-${[...ids].join()}`); };
  const place4 = (b: Box, patch: Partial<Box>) => { const ids = new Set(chosen.map((i) => i.id)), to = { ...b, ...patch }; change((x) => changeItems(x, ids, (i) => resized(i, b, to)), `box-${Object.keys(patch).join()}-${[...ids].join()}`); };
  const look = drawing ? (
    <><LookPanel key={tool} v={brushes[tool]} set={(p) => setBrushes((b) => ({ ...b, [tool]: { ...b[tool], ...p } }))} d={d} pins={pins} files={files} brush />
      <Field label="Goes on">{(c) => <Select id={c.id} value={layer ?? "fits"} onValueChange={(v) => setLayer(v === "fits" ? null : v)} options={[{ value: "fits", label: "The layer that suits it" }, ...[...d.layers].reverse().map((l) => ({ value: l.id, label: l.name || "Untitled layer" }))]} />}</Field></>
  ) : chosen.length ? (
    <>
      {same ? <LookPanel key={chosen.map((i) => i.id).join()} v={chosen[0]} set={edit} d={d} pins={pins} files={files} brush={false} onRepin={one?.t === "pin" ? () => setAsking({ what: "repin" }) : undefined} /> : <p className="text-ui-sm text-muted">{chosen.length} different things are chosen. Move, resize or turn them together.</p>}
      <div className="grid gap-3 border-t pt-4">
        <div className="flex flex-wrap gap-1">{bendable && <Button size="sm" aria-pressed={bending} look={bending ? "primary" : "secondary"} onClick={() => { setBending(!bending); setCorner(null); }}>Edit points</Button>}
          <Tooltip label="Forward" keys="]"><IconButton label="Bring forward" onClick={() => apply((x) => shiftItems(x, sel, 1))}><CaretUpIcon /></IconButton></Tooltip><Tooltip label="Back" keys="["><IconButton label="Send back" onClick={() => apply((x) => shiftItems(x, sel, -1))}><CaretDownIcon /></IconButton></Tooltip>
          <Tooltip label="Copy" keys="Ctrl D"><IconButton label="Make a copy" onClick={() => paste(chosen, 30)}><CopySimpleIcon /></IconButton></Tooltip><Tooltip label="Delete" keys="Del"><IconButton label="Delete" onClick={() => { setCorner(null); const ids = sel; apply((x) => removeItems(x, ids)); choose([]); }}><TrashIcon /></IconButton></Tooltip></div>
        <Field label="Layer">{(c) => <Select id={c.id} value={mine?.id} onValueChange={(v) => { const ids = sel; apply((x) => moveToLayer(x, ids, v)); }} options={[...d.layers].reverse().map((l) => ({ value: l.id, label: l.name || "Untitled layer" }))} />}</Field>
        {box && <div className="grid grid-cols-4 gap-2"><NumberField label="Left" step={1} value={box.x} min={-100_000} max={100_000} onChange={(x) => place4(box, { x })} /><NumberField label="Top" step={1} value={box.y} min={-100_000} max={100_000} onChange={(y) => place4(box, { y })} /><NumberField label="Wide" step={1} value={box.w} min={1} max={100_000} onChange={(w) => place4(box, one?.t === "symbol" || one?.t === "label" || one?.t === "pin" ? { w, h: (box.h * w) / (box.w || 1) } : { w })} /><NumberField label="High" step={1} value={box.h} min={1} max={100_000} onChange={(h) => place4(box, one?.t === "symbol" || one?.t === "label" || one?.t === "pin" ? { h, w: (box.w * h) / (box.h || 1) } : { h })} /></div>}
      </div>
    </>
  ) : <p className="text-ui-sm text-muted">Choose something on the map to change it, or a tool to draw something new.</p>;
  const labels = { look: drawing ? tools.find((t) => t.value === tool)!.label : "Look", layers: "Layers", map: "Map" };
  const preview = free.length ? [...draft, ...free] : over ? [...draft, over] : draft;

  return (
    <div className="relative h-map overflow-hidden bg-canvas">
      <svg ref={setSvg} viewBox={cam.viewBox} tabIndex={0} role="application" aria-label="The map. Choose a tool, then press Enter to place something in the middle. Arrow keys move what’s chosen, or the view. Everything drawn is also listed under Layers." aria-describedby="tool-hint"
        className={cx("absolute inset-0 size-full touch-none select-none -outline-offset-2", tool === "hand" || held ? "cursor-grab" : tool !== "select" && "cursor-crosshair")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={(e) => { if (tool === "select" && bendable && e.target instanceof Element && e.target.closest("[data-id]")) setBending(true); }}>
        <ChartArt d={d} pins={pins} reach={Math.round(reach)} />
        <g data-ui>
          {(tool === "area" || tool === "line" || tool === "label") && preview.length > 0 && <><path d={pathOf(preview, { closed: tool === "area" && preview.length > 2 })} fill={tool === "area" ? "var(--color-brass)" : "none"} fillOpacity={0.16} stroke="var(--color-brass)" strokeWidth={2 * px} strokeDasharray={free.length ? undefined : `${6 * px} ${4 * px}`} pointerEvents="none" />{draft.map((p, n) => <circle key={n} cx={p[0]} cy={p[1]} r={(n ? 3.5 : 6) * px} fill="var(--color-brass)" pointerEvents="none" />)}</>}
          {net && <rect x={net.x} y={net.y} width={net.w} height={net.h} fill="var(--color-brass)" fillOpacity={0.1} stroke="var(--color-brass)" strokeWidth={px} pointerEvents="none" />}
          {tool === "select" && box && !showPoints && <>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke="var(--color-brass)" strokeWidth={1.5 * px} pointerEvents="none" />
            {!(one?.t === "pin") && <>
              <g data-corner="turn" className="cursor-grab"><path d={`M${box.x + box.w / 2} ${box.y}V${box.y - 24 * px}`} stroke="var(--color-brass)" strokeWidth={1.5 * px} /><circle cx={box.x + box.w / 2} cy={box.y - 24 * px} r={14 * px} fill="transparent" /><circle cx={box.x + box.w / 2} cy={box.y - 24 * px} r={6 * px} fill="var(--color-canvas)" stroke="var(--color-brass)" strokeWidth={2 * px} /></g>
              {corners.map((c) => { const [x, y] = spotOf(c, box); return <g key={c} data-corner={c} className={c === "n" || c === "s" ? "cursor-ns-resize" : c === "e" || c === "w" ? "cursor-ew-resize" : c === "nw" || c === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"}><rect x={x - 10 * px} y={y - 10 * px} width={20 * px} height={20 * px} fill="transparent" /><rect x={x - 4 * px} y={y - 4 * px} width={8 * px} height={8 * px} fill="var(--color-canvas)" stroke="var(--color-brass)" strokeWidth={2 * px} /></g>; })}
            </>}
          </>}
          {showPoints && one && <>
            <path d={pathOf(showPoints, { closed: one.t === "area" })} fill="none" stroke="var(--color-brass)" strokeWidth={px} strokeDasharray={`${4 * px} ${3 * px}`} pointerEvents="none" />
            {showPoints.length < 200 && showPoints.map((p, n) => { const q = showPoints[n + 1] ?? (one.t === "area" ? showPoints[0] : null); return q && <g key={`b${n}`} data-between={n} className="cursor-copy"><circle cx={(p[0] + q[0]) / 2} cy={(p[1] + q[1]) / 2} r={9 * px} fill="transparent" /><circle cx={(p[0] + q[0]) / 2} cy={(p[1] + q[1]) / 2} r={3 * px} fill="var(--color-brass)" fillOpacity={0.6} /></g>; })}
            {showPoints.map((p, n) => <g key={n} data-point={n} className="cursor-move"><circle cx={p[0]} cy={p[1]} r={10 * px} fill="transparent" /><circle cx={p[0]} cy={p[1]} r={5 * px} fill={corner === n ? "var(--color-brass)" : "var(--color-canvas)"} stroke="var(--color-brass)" strokeWidth={2 * px} /></g>)}
          </>}
        </g>
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-start gap-2">
          <div className={cx(float, "flex min-w-0 items-center pr-4 max-md:pr-0")}><Tooltip label="Back to the page" side="bottom"><Link href={`/e/${id}`} aria-label="Back to the page" className="grid size-control shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-raised hover:text-text max-md:size-touch"><ArrowLeftIcon aria-hidden className="size-icon" /></Link></Tooltip><span className="max-w-list truncate font-reading text-ui font-semibold max-md:hidden">{title || "Untitled map"}</span></div>
          <div role="toolbar" aria-label="Steps" className={cx(float, "flex")}><Tooltip label="Undo" keys="Ctrl Z" side="bottom"><IconButton label="Undo" disabled={!past.back.length} onClick={() => setPast(undo)}><ArrowCounterClockwiseIcon /></IconButton></Tooltip><Tooltip label="Redo" keys="Ctrl Shift Z" side="bottom"><IconButton label="Redo" disabled={!past.ahead.length} onClick={() => setPast(redo)}><ArrowClockwiseIcon /></IconButton></Tooltip></div>
          <div role="toolbar" aria-label="View" className={cx(float, "ml-auto flex")}>
            <Tooltip label="Zoom out" keys="−" side="bottom"><IconButton label="Zoom out" className="max-md:hidden" onClick={() => cam.zoomAt(0.8)}><MinusIcon /></IconButton></Tooltip><Tooltip label="Zoom in" keys="+" side="bottom"><IconButton label="Zoom in" className="max-md:hidden" onClick={() => cam.zoomAt(1.25)}><PlusIcon /></IconButton></Tooltip>
            <Tooltip label="Show all of it" keys="0" side="bottom"><IconButton label="Show all of it" onClick={cam.fit}><CornersOutIcon /></IconButton></Tooltip><Tooltip label="Export" side="bottom"><IconButton label="Export the map" onClick={() => setAsking({ what: "export" })}><DownloadSimpleIcon /></IconButton></Tooltip><Tooltip label="Settings and layers" side="bottom"><IconButton label="Settings and layers" aria-expanded={panel !== null} aria-pressed={panel !== null} onClick={() => setPanel(panel ? null : "look")}><SlidersHorizontalIcon /></IconButton></Tooltip>
          </div>
        </div>
        <div className="flex min-h-0 grow items-start gap-3 max-md:flex-col-reverse max-md:justify-start">
          <div role="toolbar" aria-label="Tools" aria-orientation="vertical" className={cx(float, "flex flex-col max-md:max-w-full max-md:flex-row max-md:self-center max-md:overflow-x-auto")}>{tools.map((t) => <Tooltip key={t.value} label={t.label} keys={t.keys} side="right"><IconButton label={t.label} aria-pressed={tool === t.value} onClick={() => pick(t.value)} className="shrink-0"><t.Glyph /></IconButton></Tooltip>)}</div>
          {panel && <section aria-label="Settings and layers" className={cx(float, "ml-auto flex max-h-full w-aside min-h-0 animate-fade-in flex-col max-md:max-h-map-panel max-md:w-full")}>
            <div className="flex shrink-0 items-center border-b pr-1"><div role="tablist" aria-label="Settings and layers" className="flex grow">{(["look", "layers", "map"] as const).map((v) => <button key={v} type="button" role="tab" id={`tab-${v}`} aria-controls="panel-body" aria-selected={panel === v} onClick={() => setPanel(v)} className="-mb-px h-control border-b-2 border-transparent px-4 text-ui-sm text-muted -outline-offset-2 transition-colors hover:text-text aria-selected:border-brass aria-selected:text-text max-md:h-touch">{labels[v]}</button>)}</div><IconButton label="Close the panel" onClick={() => setPanel(null)}><XIcon /></IconButton></div>
            <div role="tabpanel" id="panel-body" aria-labelledby={`tab-${panel}`} tabIndex={0} className="relative grid min-h-0 grid-cols-1 content-start gap-4 overflow-y-auto p-4 -outline-offset-2">
              {panel === "look" ? look : panel === "layers" ? <LayersPanel d={d} change={change} active={layer} setActive={setLayer} sel={sel} pins={pins} choose={(x, add) => { setTool("select"); choose(add ? [...sel, x] : [x]); }} /> : <MapPanel d={d} change={change} onGround={() => setAsking({ what: "ground" })} snap={snap} setSnap={setSnap} />}
            </div>
          </section>}
        </div>
        <p id="tool-hint" role="status" className={cx(hint ? cx(float, "max-w-palette self-center px-3 py-2 text-ui-sm text-muted max-md:order-first") : "sr-only")}>{showPoints ? "Drag a point to move it. Drag a small dot to add one. Delete removes the chosen point." : hint}</p>
      </div>

      <PagePicker open={asking?.what === "pin" || asking?.what === "repin"} onOpenChange={(o) => { if (!o) setAsking(null); }} title="Which page is here?" exclude={[id]} onPick={(e) => { const a = asking; setAsking(null); void learn(e.id); if (a?.what === "pin") put({ ...brushes.pin, id: uid(), at: a.at, entryId: e.id }, true); else edit({ entryId: e.id }); }} />
      <MediaPicker open={asking?.what === "picture" || asking?.what === "ground"} onOpenChange={(o) => { if (!o) setAsking(null); }} kind="image" onPick={([file]) => {
        const what = asking?.what, img = new Image(); setAsking(null); if (!file) return;
        img.onload = () => { const [w, h] = [img.naturalWidth || 100, img.naturalHeight || 100]; if (what === "ground") { apply((x) => ({ ...x, ground: { ...x.ground, file }, ...(itemsIn(x).length ? {} : { size: groundSize(w, h) }) })); return; } const k = (Math.min(...d.size) / 2) / Math.max(w, h); put({ id: uid(), t: "picture", at: tidy(cam.middle), w: Math.round(w * k), h: Math.round(h * k), turn: 0, file, opacity: 1 }, true); };
        img.onerror = () => toast({ title: "That picture couldn’t be opened", error: true }); img.src = fileUrl(file);
      }} />
      {asking?.what === "export" && <ExportMap svg={svg} size={d.size} title={title} onClose={() => setAsking(null)} />}
    </div>
  );
}
/** A map drawn over a picture has the picture's shape. */
const groundSize = (w: number, h: number): Point => { const k = 2400 / Math.max(w, h); return [Math.max(100, Math.round(w * k)), Math.max(100, Math.round(h * k))]; };
