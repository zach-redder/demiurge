"use client";

import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowLeftIcon, ArrowSquareOutIcon, ClockCounterClockwiseIcon, CopySimpleIcon, CornersOutIcon, DotsThreeIcon, FilePlusIcon, GraphIcon, ImageIcon, InfoIcon, LineSegmentIcon, MinusIcon, NoteIcon, PlusIcon, SparkleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent as Press } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cx, type Accent } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/feedback";
import { Menu, Tooltip } from "@/components/ui/overlays";
import { popupOpen, typing } from "@/components/ui/popup-open";
import { useToast } from "@/components/ui/toast";
import { QuietInput } from "@/components/entry/quiet";
import type { Brief } from "@/components/world/context";
import { useKept } from "@/components/world/kept";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { getBrief } from "@/components/world/use-brief";
import { call, fileUrl, messageOf, upload } from "@/lib/api";
import * as b from "@/lib/board";
import type { Board, Card } from "@/lib/board";
import { pastOf, redo, step, uid, undo, type Box, type Past, type Point } from "@/lib/chart";
import { linkPages, relinkPages, restorePages, trashPages, unlinkPages } from "@/server/actions/entries";
import type { BoardData, RealLink } from "@/server/world/board";
import { BoardCard, BoardLine, LineLabel } from "./cards";
import { IdeaPanel, RealPanel } from "./line-panel";

const COPIED = "application/x-demiurge-board", accents: { value: Accent; label: string }[] = [{ value: "faint", label: "Grey" }, { value: "brass", label: "Brass" }, { value: "teal", label: "Teal" }, { value: "violet", label: "Violet" }, { value: "ember", label: "Ember" }, { value: "pale", label: "Pale blue" }];
const pageAt = (text: string) => { try { const u = new URL(text.trim()); return u.origin === window.location.origin ? /^\/e\/([0-9a-f-]{36})/.exec(u.pathname)?.[1] ?? null : null; } catch { return null; } };
const sizeOf = (file: string) => new Promise<Point>((done, fail) => { const img = new Image(); img.onload = () => done([img.naturalWidth || 320, img.naturalHeight || 240]); img.onerror = () => fail(new Error("That picture couldn’t be opened.")); img.src = fileUrl(file); });

const cardName = (c: Card | undefined, known: ReadonlyMap<string, Brief | null>) => (!c ? "" : c.t === "page" ? known.get(c.entryId)?.title || "Untitled" : c.t === "picture" ? "the picture" : `“${c.text.trim().slice(0, 40) || "Empty note"}”`);

export function BoardEditor({ data }: { data: BoardData }) {
  const router = useRouter(), toast = useToast(), [real, setReal] = useState(data.real), [pages, setPages] = useState(data.pages), asked = useRef([...b.pagesOn(data.board)].sort().join());
  const { saver, opened, notices, start } = useKept<Board>({
    id: data.id, version: data.version, first: data.board ?? b.emptyBoard(), url: `/api/board/${data.id}`, read: (p) => p.board, noun: "board",
    onNews: (now) => { const x = now as BoardData; setReal(x.real); setPages(x.pages); setTitle(x.title); },
    // Once the server knows what's on the board, it can say what's already true between those pages.
    onSaved: ({ patch }) => { if (!patch.board) return; const now = [...b.pagesOn(patch.board)].sort().join(); if (now === asked.current) return; asked.current = now; void call<BoardData>(`/api/board/${data.id}`).then((x) => setReal(x.real), () => {}); },
  });
  const [title, setTitle] = useState(start?.patch.title ?? data.title), save = useCallback((board: Board) => saver.change({ board }), [saver]);
  const trash = async () => {
    try {
      await saver.flush(); router.push("/workshop"); await trashPages([data.id]);
      toast({ title: `${title || "The board"} is in the trash`, action: { label: "Undo", onClick: () => void restorePages([data.id]).then(() => router.push(`/e/${data.id}/board`), () => toast({ title: "It wasn’t restored", description: "You can restore it from the trash.", error: true })) } });
    } catch (e) { toast({ title: "The board wasn’t moved to the trash", description: messageOf(e), error: true }); }
  };
  return (
    <main className="relative">
      <h1 className="sr-only">{title || "Untitled board"}</h1>
      {notices}
      <Canvas key={opened.round} id={data.id} title={title} onTitle={(t) => { setTitle(t); saver.change({ title: t }); }} first={opened.value} pages={pages} real={real} setReal={setReal} onChange={save} onTrash={() => void trash()} />
    </main>
  );
}

type Gesture = { from: Board; run: string; start: Point; went: boolean; card: string | null } & (
  | { kind: "move"; ids: ReadonlySet<string>; only: string | null } | { kind: "size"; id: string; w: number; ratio: number | null } | { kind: "pan"; last: Point } | { kind: "catch"; add: ReadonlySet<string> } | { kind: "join"; source: string });

function Canvas({ id, title, onTitle, first, pages, real, setReal, onChange, onTrash }: { id: string; title: string; onTitle: (t: string) => void; first: Board; pages: Brief[]; real: RealLink[]; setReal: (f: (r: RealLink[]) => RealLink[]) => void; onChange: (d: Board) => void; onTrash: () => void }) {
  const toast = useToast(), router = useRouter(), stage = useRef<HTMLDivElement>(null), [past, setPast] = useState<Past<Board>>(() => pastOf(first)), d = past.now;
  const [box, setBox] = useState<Point>([0, 0]), [view, setView] = useState<b.View | null>(null), v = view ?? { x: 0, y: 0, zoom: 1 }, [heights, setHeights] = useState<b.Heights>(new Map());
  const [sel, setSel] = useState<ReadonlySet<string>>(new Set()), [line, setLine] = useState<{ id: string; fresh: boolean } | null>(null), [editing, setEditing] = useState<{ id: string; run: string } | null>(null);
  /** Drawing a line: the card it starts at, once there is one */
  const [joining, setJoining] = useState<{ source: string | null; at: Point | null } | null>(null), [net, setNet] = useState<Box | null>(null), [held, setHeld] = useState(false), [truth, setTruth] = useState(true);
  const [known, setKnown] = useState<ReadonlyMap<string, Brief | null>>(() => new Map([...[...b.pagesOn(first)].map((x) => [x, null] as const), ...pages.map((p) => [p.id, p] as const)]));
  const [asking, setAsking] = useState<{ what: "page" } | { what: "picture" } | { what: "become"; id: string; start: string } | null>(null);
  const gesture = useRef<Gesture | null>(null), fingers = useRef(new Map<number, Point>()), tapped = useRef({ on: "", at: 0 }), written = useRef(first), nudges = useRef({ key: "", n: 0, at: 0 });

  useEffect(() => { if (past.now !== written.current) { written.current = past.now; onChange(past.now); } }, [past.now, onChange]);
  // Pages that weren't here when the board was opened.
  const looked = useRef(new Set<string>());
  useEffect(() => { for (const x of b.pagesOn(d)) if (!known.has(x) && !looked.current.has(x)) { looked.current.add(x); void getBrief(x).then((p) => setKnown((k) => new Map(k).set(x, p ?? null)), () => looked.current.delete(x)); } }, [d, known]);

  /* Sizes. The board opens with everything in view, and from then on only moves when it's moved. */
  const sized = useEffectEvent((w: number, h: number) => { setBox([w, h]); if (!view && w) setView(b.fitted(b.boxAround(first.cards.map((c) => b.boxOf(c, heights))), [w, h])); });
  useEffect(() => { const el = stage.current!, see = new ResizeObserver(([e]) => sized(e.contentRect.width, e.contentRect.height)); see.observe(el); return () => see.disconnect(); }, []);
  const [measure] = useState(() => new ResizeObserver((list) => setHeights((was) => { const next = new Map(was); let changed = false; for (const { target } of list) { const el = target as HTMLElement, h = el.offsetHeight; if (h && next.get(el.dataset.card!) !== h) { next.set(el.dataset.card!, h); changed = true; } } return changed ? next : was; })));
  const watch = useCallback((el: HTMLElement) => { measure.observe(el); return () => measure.unobserve(el); }, [measure]);

  const cards = useMemo(() => new Map(d.cards.map((c) => [c.id, c])), [d.cards]), boxes = useMemo(() => new Map(d.cards.map((c) => [c.id, b.boxOf(c, heights)])), [d.cards, heights]);
  const chosen = useMemo(() => d.cards.filter((c) => sel.has(c.id)), [d.cards, sel]), one = chosen.length === 1 ? chosen[0] : null, drawn = line ? d.lines.find((l) => l.id === line.id) ?? null : null;
  const pageName = (entryId: string) => known.get(entryId)?.title || "Untitled";
  // Each pair of pages gets one line for all that's true between them.
  const truths = useMemo(() => {
    const at = new Map<string, string>(); for (const c of d.cards) if (c.t === "page" && !at.has(c.entryId)) at.set(c.entryId, c.id);
    const groups = new Map<string, { id: string; from: string; to: string; links: RealLink[] }>();
    for (const l of real) { const [from, to] = [at.get(l.from), at.get(l.to)]; if (!from || !to || from === to) continue; const key = [from, to].sort().join(), g = groups.get(key); if (g) g.links.push(l); else groups.set(key, { id: `real-${key}`, from, to, links: [l] }); }
    return [...groups.values()];
  }, [d.cards, real]);
  const shownTruth = truth && line ? truths.find((t) => t.id === line.id) ?? null : null;

  /* Changing the board */
  const apply = (f: (x: Board) => Board, run: string | null = null) => setPast((p) => step(p, f(p.now), run));
  const choose = (ids: Iterable<string>) => { setSel(new Set(ids)); setLine(null); };
  const middle = (): Point => b.onBoard(v, [box[0] / 2, box[1] / 2]);
  const add = (list: Card[], near: Point, exact = false, run: string | null = null) => {
    if (d.cards.length + list.length > b.MOST_CARDS) { toast({ title: "This board is full", description: `A board holds ${b.MOST_CARDS.toLocaleString("en")} things. Start another one beside it.`, error: true }); return false; }
    apply((x) => { let next = x; for (const c of list) { const size = b.boxOf(c, heights), taken = next.cards.map((o) => b.boxOf(o, heights)); next = b.addCards(next, { ...c, at: exact ? [near[0] - size.w / 2, near[1] - size.h / 2] : b.freeSpot(taken, [size.w, size.h], near) }); } return next; }, run);
    choose(list.map((c) => c.id)); setJoining(null); return true;
  };
  const write = (near: Point, exact: boolean, from?: string) => { const note = uid(), run = `note-${note}`; if (!add([{ id: note, t: "note", at: near, w: b.usual.note, text: "", accent: null }], near, exact, run)) return; if (from) apply((x) => b.addLine(x, from, note), run); setEditing({ id: note, run }); };
  const addPages = (ids: string[], near = middle()) => add(ids.map((entryId): Card => ({ id: uid(), t: "page", at: near, w: b.usual.page, entryId })), near);
  const addPictures = async (files: string[], near = middle()) => { try { add(await Promise.all(files.map(async (file): Promise<Card> => { const [w, h] = await sizeOf(file); return { id: uid(), t: "picture", at: near, w: b.usual.picture, h: Math.max(10, Math.round((b.usual.picture * h) / w)), file }; })), near); } catch (e) { toast({ title: "The picture wasn’t added", description: messageOf(e), error: true }); } };
  const addFiles = async (files: File[], near = middle()) => { const done: string[] = []; for (const f of files) try { done.push((await upload(f)).id); } catch (e) { toast({ title: `${f.name} wasn’t added`, description: messageOf(e), error: true }); } if (done.length) await addPictures(done, near); };
  const addText = (text: string, near = middle()) => { const page = pageAt(text); if (page) addPages([page], near); else if (text.trim()) add([{ id: uid(), t: "note", at: near, w: b.usual.note, text: text.trim().slice(0, 10_000), accent: null }], near); };
  const drop = () => { if (drawn) { const x = drawn.id; apply((y) => b.removeLine(y, x)); setLine(null); } else if (chosen.length) { const ids = new Set(sel); apply((x) => b.removeCards(x, ids)); choose([]); } stage.current?.focus({ preventScroll: true }); };
  const again = () => { if (!chosen.length) return; const { board, ids } = b.copyCards(d, sel, [32, 32]); apply(() => board); choose(ids); };
  const join = (from: string, to: string) => { const old = b.lineBetween(d, from, to), made = old?.id ?? uid(); if (!old) apply((x) => b.addLine(x, from, to, "", made)); setSel(new Set()); setJoining(null); setLine({ id: made, fresh: !old }); };
  const connect = () => { if (chosen.length === 2) join(chosen[0].id, chosen[1].id); else setJoining(joining ? null : { source: one?.id ?? null, at: null }); };
  const onText = useCallback((card: string, text: string) => setPast((p) => step(p, b.changeCard(p.now, card, { text }), `note-${card}`)), []);
  // A note nobody wrote in goes away again, together with any line that made it.
  const onDone = useCallback(() => setEditing((now) => { if (now) setPast((p) => { const c = p.now.cards.find((x) => x.id === now.id); return c?.t === "note" && !c.text.trim() ? step(p, b.removeCards(p.now, new Set([c.id])), now.run) : { ...p, run: null }; }); return null; }), []);
  const edit = (card: string) => { choose([card]); setEditing({ id: card, run: `note-${card}` }); };

  /* Lines that turn out to be true */
  const makeReal = async (l: b.Line, relationId: string, backwards: boolean, name: string) => {
    const [x, y] = [cards.get(l.from), cards.get(l.to)]; if (x?.t !== "page" || y?.t !== "page") return;
    const [from, to] = backwards ? [y.entryId, x.entryId] : [x.entryId, y.entryId], old = real.some((r) => r.manual && r.relationId === relationId && r.from === from && r.to === to), said = l.label.trim();
    // The line is gone from every step back as well: undoing something else must not bring back a guess about what's now a fact.
    const settle = () => { const off = (z: Board) => b.removeLine(z, l.id); setPast((p) => ({ now: off(p.now), back: p.back.map(off), ahead: p.ahead.map(off), run: null })); setTruth(true); setLine(null); };
    if (old) { settle(); toast({ title: "Your world already knew that" }); return; }
    try {
      const { id: made, made: fresh } = await linkPages({ sourceId: x.entryId, targetId: y.entryId, relationTypeId: relationId, backwards, note: said.toLowerCase() === name.toLowerCase() ? "" : said });
      setReal((r) => [...r.filter((o) => o.id !== made), { id: made, from: x.entryId, to: y.entryId, relationId, name, manual: true }]); settle();
      if (!fresh) { toast({ title: "Your world already knew that" }); return; }
      toast({ title: "Now it’s true", description: `${pageName(x.entryId)} is ${name} ${pageName(y.entryId)}.`, action: { label: "Undo", onClick: () => void unlinkPages(made).then(() => { setReal((r) => r.filter((o) => o.id !== made)); setPast((p) => step(p, b.addLine(p.now, l.from, l.to, l.label, l.id))); }, () => toast({ title: "The connection wasn’t removed", error: true })) } });
    } catch (e) { toast({ title: "The connection wasn’t made", description: messageOf(e), error: true }); }
  };
  const unmake = async (l: RealLink) => {
    try { await unlinkPages(l.id); setReal((r) => r.filter((o) => o.id !== l.id)); setLine(null); toast({ title: "The connection is gone", action: { label: "Undo", onClick: () => void relinkPages(l.id).then((made) => setReal((r) => [...r, { ...l, id: made }]), () => toast({ title: "The connection wasn’t made again", error: true })) } }); }
    catch (e) { toast({ title: "The connection wasn’t removed", description: messageOf(e), error: true }); }
  };

  /* Moving around */
  const zoom = (by: number, at: Point = [box[0] / 2, box[1] / 2]) => setView((now) => b.zoomed(now ?? v, by, at)), pan = (dx: number, dy: number) => setView((now) => { const x = now ?? v; return { ...x, x: x.x + dx, y: x.y + dy }; });
  const fit = () => setView(b.fitted(b.boxAround([...boxes.values()]), box));
  const inside = (e: { clientX: number; clientY: number }): Point => { const r = stage.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, spot = (e: { clientX: number; clientY: number }) => b.onBoard(v, inside(e));
  const turn = useEffectEvent((e: WheelEvent) => { if (e.target instanceof Element && e.target.closest("[data-panel]")) return; e.preventDefault(); if (e.shiftKey && !e.ctrlKey) pan(-(e.deltaX || e.deltaY), 0); else zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.004)), inside(e)); });
  useEffect(() => { const el = stage.current!, on = (e: WheelEvent) => turn(e); el.addEventListener("wheel", on, { passive: false }); return () => el.removeEventListener("wheel", on); }, []);
  /** Brings a card reached with the keyboard into the window. */
  const reveal = (card: string) => { const x = boxes.get(card); if (!x) return; const [l, t, r, m] = [x.x * v.zoom + v.x, x.y * v.zoom + v.y, (x.x + x.w) * v.zoom + v.x, (x.y + x.h) * v.zoom + v.y], room = 72; pan(l < room ? room - l : r > box[0] - room ? box[0] - room - r : 0, t < room ? room - t : m > box[1] - room ? box[1] - room - m : 0); };

  // While the view moves, everything on it is one layer, so shadows aren't painted again on every frame. Standing still it is drawn afresh, so words are sharp at any size.
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = sheet.current!; el.style.willChange = "transform"; const still = setTimeout(() => { el.style.willChange = ""; }, 200); return () => clearTimeout(still); }, [v.x, v.y, v.zoom]);

  /* The pointer */
  const cardAt = (e: { clientX: number; clientY: number }) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-card]")?.dataset.card ?? null;
  const down = (e: Press<HTMLDivElement>) => {
    const hit = e.target as HTMLElement; /* React also sends presses here from menus and pickers opened by the board, which stand outside it on the page. */ if (e.button === 2 || !e.currentTarget.contains(hit) || hit.closest("a, input, textarea, [data-panel]")) return;
    e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size > 1) { const g = gesture.current; if (g?.went && (g.kind === "move" || g.kind === "size")) apply(() => g.from, g.run); gesture.current = null; setNet(null); if (joining?.at) setJoining(null); return; }
    const card = hit.closest<HTMLElement>("[data-card]")?.dataset.card ?? null, base = { from: d, run: uid(), start: spot(e), went: false, card }, grip = hit.closest<HTMLElement>("[data-size]")?.dataset.size, source = hit.closest<HTMLElement>("[data-join]")?.dataset.join, on = hit.closest<HTMLElement>("[data-line]")?.dataset.line;
    if (e.button === 1 || held) { e.preventDefault(); gesture.current = { ...base, kind: "pan", last: [e.clientX, e.clientY] }; return; }
    if (joining && card) { const from = joining.source ?? card; /* Joined on the way up: the press itself would take the focus from the line’s words. */ gesture.current = { ...base, kind: "join", source: from }; setJoining({ source: from, at: null }); return; }
    if (source) { gesture.current = { ...base, kind: "join", source }; return; }
    const sizing = grip ? cards.get(grip) : null; if (sizing) { gesture.current = { ...base, kind: "size", id: sizing.id, w: sizing.w, ratio: sizing.t === "picture" ? sizing.h / sizing.w : null }; return; }
    if (on) { setSel(new Set()); setLine({ id: on, fresh: false }); return; }
    if (card) {
      if (e.shiftKey) { const next = new Set(sel); if (next.has(card)) next.delete(card); else next.add(card); choose(next); return; }
      const already = sel.has(card), ids = already ? sel : new Set([card]); if (!already) choose(ids); else setLine(null);
      gesture.current = { ...base, kind: "move", ids, only: already && sel.size > 1 ? card : null }; return;
    }
    if (joining) setJoining(null); if (!e.shiftKey) choose([]);
    gesture.current = e.shiftKey ? { ...base, kind: "catch", add: sel } : { ...base, kind: "pan", last: [e.clientX, e.clientY] };
  };
  const move = (e: Press<HTMLDivElement>) => {
    const last = fingers.current.get(e.pointerId); if (!last) { if (joining?.source) setJoining({ ...joining, at: spot(e) }); return; }
    if (fingers.current.size === 2) {
      const [x, y] = [...fingers.current.values()], before = Math.hypot(x[0] - y[0], x[1] - y[1]), mid = [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2]; fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
      const [c, f] = [...fingers.current.values()], to = [(c[0] + f[0]) / 2, (c[1] + f[1]) / 2]; pan(to[0] - mid[0], to[1] - mid[1]); if (before) zoom(Math.hypot(c[0] - f[0], c[1] - f[1]) / before, inside({ clientX: to[0], clientY: to[1] })); return;
    }
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const g = gesture.current; if (!g) return; const p = spot(e), dx = p[0] - g.start[0], dy = p[1] - g.start[1];
    // A hand is never quite still, so a press only becomes a drag after a few pixels.
    if (g.kind === "pan") { const [mx, my] = [e.clientX - g.last[0], e.clientY - g.last[1]]; if (!g.went && Math.hypot(mx, my) < 4) return; g.went = true; g.last = [e.clientX, e.clientY]; pan(mx, my); return; }
    if (!g.went && Math.hypot(dx, dy) * v.zoom < 4) return; g.went = true;
    if (g.kind === "move") { const far: Point = e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy]; apply(() => b.moveCards(b.raiseCards(g.from, g.ids), g.ids, far), g.run); }
    else if (g.kind === "size") { const w = Math.round(Math.min(b.WIDEST, Math.max(b.NARROWEST, g.w + dx))); apply(() => b.changeCard(g.from, g.id, { w, ...(g.ratio ? { h: Math.round(w * g.ratio) } : {}) }), g.run); }
    else if (g.kind === "join") setJoining({ source: g.source, at: p }); else setNet({ x: Math.min(p[0], g.start[0]), y: Math.min(p[1], g.start[1]), w: Math.abs(dx), h: Math.abs(dy) });
  };
  const up = (e: Press<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId); const g = gesture.current; gesture.current = null; if (!g) return; if (e.type === "pointercancel") { setNet(null); setJoining(null); return; }
    if (g.kind === "join") { const to = cardAt(e); if (to && to !== g.source) join(g.source, to); else if (g.went && !to) { setJoining(null); write(spot(e), true, g.source); } else setJoining(joining ? { source: g.source, at: null } : null); return; }
    if (g.kind === "catch") { if (net) choose([...g.add, ...d.cards.filter((c) => b.touches(boxes.get(c.id)!, net)).map((c) => c.id)]); setNet(null); return; }
    if (g.went || e.button === 1) return;
    if (g.kind === "move" && g.only) choose([g.only]);
    const on = g.card ?? "board", twice = tapped.current.on === on && e.timeStamp - tapped.current.at < 350; tapped.current = { on, at: twice ? 0 : e.timeStamp }; if (!twice) return;
    const c = g.card ? cards.get(g.card) : null; if (!g.card) write(g.start, true); else if (c?.t === "note") edit(c.id); else if (c?.t === "page" && known.get(c.entryId)) router.push(`/e/${c.entryId}`);
  };

  /* The keyboard */
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.type === "keyup") { if (e.code === "Space") setHeld(false); return; }
    if (typing(e) || asking || popupOpen() || e.defaultPrevented) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), on = e.target instanceof HTMLElement ? e.target : null, card = on?.dataset.card, here = on === stage.current || on === document.body || Boolean(card), done = () => e.preventDefault();
    if (c && k === "z") { done(); setPast(e.shiftKey ? redo : undo); return; } if (c && k === "y") { done(); setPast(redo); return; }
    if (c && k === "a" && here) { done(); choose(d.cards.map((x) => x.id)); return; } if (c && k === "d" && chosen.length) { done(); again(); return; }
    if (c || e.altKey) return;
    if (k === "delete" || k === "backspace") { done(); drop(); return; }
    if (k === "escape") { if (joining) setJoining(null); else if (line) setLine(null); else choose([]); return; }
    if (k === "+" || k === "=") return zoom(1.25); if (k === "-") return zoom(0.8); if (k === "0") return fit();
    if (here) {
      if (k === "enter" && card) { done(); if (joining?.source && joining.source !== card) join(joining.source, card); else { const x = cards.get(card); if (x?.t === "note") edit(card); else if (x?.t === "page" && known.get(x.entryId)) router.push(`/e/${x.entryId}`); } return; }
      if (e.code === "Space") { done(); setHeld(true); return; }
      const way = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, Point>)[k];
      if (way) { done(); if (!chosen.length) { pan(-way[0] * 60, -way[1] * 60); return; } const far = e.shiftKey ? 32 : 8, ids = new Set(sel), n = nudges.current, same = [...ids].join(); nudges.current = { key: same, n: n.key === same && e.timeStamp - n.at < 800 ? n.n : n.n + 1, at: e.timeStamp }; apply((x) => b.moveCards(x, ids, [way[0] * far, way[1] * far]), `nudge-${nudges.current.n}`); return; }
    }
    if (e.shiftKey) return;
    if (k === "n") { done(); write(middle(), false); } else if (k === "p") { done(); setAsking({ what: "page" }); } else if (k === "i") { done(); setAsking({ what: "picture" }); } else if (k === "l") { done(); connect(); }
  });
  const clip = useEffectEvent((e: ClipboardEvent) => {
    if (typing(e) || asking || !e.clipboardData) return;
    if (e.type === "paste") {
      const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/")), ours = b.unpacked(e.clipboardData.getData(COPIED)), text = e.clipboardData.getData("text/plain");
      if (!files.length && !ours && !text.trim()) return; e.preventDefault();
      if (ours) { const all = new Set(ours.cards.map((c) => c.id)), around = b.boxAround(ours.cards.map((c) => b.boxOf(c, heights)))!, [mx, my] = middle(), { board, ids } = b.copyCards(ours, all, [mx - around.x - around.w / 2 + 16, my - around.y - around.h / 2 + 16]), fresh = new Set(ids); if (d.cards.length + ids.length > b.MOST_CARDS) return; apply((x) => ({ cards: [...x.cards, ...board.cards.filter((c) => fresh.has(c.id))], lines: [...x.lines, ...board.lines.filter((l) => fresh.has(l.from))] })); choose(ids); }
      else if (files.length) void addFiles(files); else addText(text);
      return;
    }
    // Words chosen on the screen are copied as words.
    if (!chosen.length || window.getSelection()?.toString()) return; e.preventDefault();
    e.clipboardData.setData(COPIED, b.packed(d, sel)); e.clipboardData.setData("text/plain", chosen.map((x) => (x.t === "note" ? x.text : x.t === "page" ? `${window.location.origin}/e/${x.entryId}` : "")).filter(Boolean).join("\n")); if (e.type === "cut") drop();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => key(e), copy = (e: ClipboardEvent) => clip(e), kinds = ["copy", "cut", "paste"] as const;
    window.addEventListener("keydown", on); window.addEventListener("keyup", on); for (const k of kinds) window.addEventListener(k, copy);
    return () => { window.removeEventListener("keydown", on); window.removeEventListener("keyup", on); for (const k of kinds) window.removeEventListener(k, copy); };
  }, []);

  const float = "pointer-events-auto rounded-card border bg-panel shadow-overlay", start = joining?.source ? boxes.get(joining.source) : null;
  const ends = (l: b.Line) => [l.from, l.to].map((x) => { const c = cards.get(x); return { entryId: c?.t === "page" ? c.entryId : null, name: cardName(c, known) }; });
  // What's on the board is only drawn again when it changes, so moving the view costs nothing but the move.
  const { strokes, words } = useMemo(() => {
    const doubled = new Set(truth ? truths.map((t) => [t.from, t.to].sort().join()) : []);
    const lines = [...(truth ? truths.map((t) => ({ id: t.id, from: t.from, to: t.to, label: [...new Set(t.links.map((l) => l.name))].join(", "), real: true, bend: 0 })) : []), ...d.lines.map((l) => ({ ...l, real: false, bend: doubled.has([l.from, l.to].sort().join()) ? 2 : 0 }))].flatMap((l) => { const [from, to] = [boxes.get(l.from), boxes.get(l.to)]; return from && to ? [{ ...l, a: from, z: to, names: `${cardName(cards.get(l.from), known)} and ${cardName(cards.get(l.to), known)}` }] : []; });
    return { strokes: lines.map((l) => <BoardLine key={l.id} id={l.id} from={l.a} to={l.z} label={l.label} real={l.real} bend={l.bend} chosen={line?.id === l.id} />), words: lines.map((l) => <LineLabel key={l.id} id={l.id} from={l.a} to={l.z} label={l.label} real={l.real} bend={l.bend} chosen={line?.id === l.id} names={l.names} />) };
  }, [truth, truths, d.lines, boxes, cards, known, line?.id]);
  const source = joining?.source, drawing = Boolean(joining), alone = one?.id, writing = editing?.id;
  const things = useMemo(() => d.cards.map((c) => { const page = c.t === "page" ? known.get(c.entryId) : undefined; return <BoardCard key={c.id} card={c} page={page ?? undefined} missing={page === null} chosen={sel.has(c.id) || source === c.id} alone={alone === c.id && !drawing} editing={writing === c.id} onText={onText} onDone={onDone} watch={watch} />; }), [d.cards, known, sel, source, drawing, alone, writing, onText, onDone, watch]);
  const dots = 32 * v.zoom * (v.zoom < 0.3 ? 4 : v.zoom < 0.6 ? 2 : 1);
  return (
    <div ref={stage} data-board role="application" tabIndex={0} aria-label="Idea board. Press N for a note, P for a page, I for a picture, L to draw a line. Tab goes from one thing to the next, and the arrow keys move it." aria-describedby="board-hint"
      className={cx("relative isolate h-map touch-none select-none overflow-clip bg-canvas -outline-offset-2", held ? "cursor-grab" : joining && "cursor-crosshair")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={(e) => { const on = (e.target as HTMLElement).closest<HTMLElement>("[data-line]")?.dataset.line; if (on && e.detail === 0) { setSel(new Set()); setLine({ id: on, fresh: true }); } }}
      onFocus={(e) => { const card = (e.target as HTMLElement).dataset.card; if (card && e.currentTarget.contains(e.target) && !gesture.current && e.target.matches(":focus-visible")) { if (!joining) choose([card]); reveal(card); } }}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }} onDrop={(e) => { if (!e.currentTarget.contains(e.target as Node)) return; e.preventDefault(); const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/")), at = spot(e); if (files.length) void addFiles(files, at); else addText(e.dataTransfer.getData("text/uri-list").split("\n")[0] || e.dataTransfer.getData("text/plain"), at); }}>
      <div aria-hidden className="nebula absolute inset-0 -z-10 opacity-50" />
      <div aria-hidden className="board-dots absolute inset-0 -z-10" style={{ backgroundSize: `${dots}px ${dots}px`, backgroundPosition: `${v.x}px ${v.y}px` }} />
      <div ref={sheet} className={cx("absolute left-0 top-0 origin-top-left", !view && "invisible")} style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.zoom})` }}>
        <svg className="pointer-events-none absolute left-0 top-0 size-px overflow-visible">
          {strokes}
          {start && joining?.at && <path d={b.lineBetweenBoxes(start, { x: joining.at[0], y: joining.at[1], w: 0, h: 0 }).d} fill="none" stroke="var(--color-brass)" strokeWidth={2} strokeDasharray="2 8" strokeLinecap="round" />}
        </svg>
        {words}
        {things}
        {net && <div aria-hidden className="pointer-events-none absolute border border-brass bg-accent-soft" style={{ left: net.x, top: net.y, width: net.w, height: net.h }} />}
      </div>

      {!d.cards.length && <div className="pointer-events-none absolute inset-0 grid place-items-center p-4"><div data-panel className="pointer-events-auto max-w-dialog"><EmptyState icon="strategy" title="An empty board" action={<div className="flex flex-wrap gap-2"><Button look="primary" onClick={() => write(middle(), false)}><NoteIcon aria-hidden className="size-icon" />Write a note</Button><Button onClick={() => setAsking({ what: "page" })}><FilePlusIcon aria-hidden className="size-icon" />Add a page</Button></div>}>Double-click anywhere to write. Drag in pages and pictures, and draw lines between things that might belong together.</EmptyState></div></div>}

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-start gap-2">
          <div data-panel className={cx(float, "flex min-w-0 items-center pr-3")}><Tooltip label="All boards" side="bottom"><Link href="/workshop" aria-label="Back to the workshop" className="grid size-control shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-raised hover:text-text max-md:size-touch"><ArrowLeftIcon aria-hidden className="size-icon" /></Link></Tooltip><QuietInput aria-label="Name of the board" placeholder="Untitled board" value={title} maxLength={500} onChange={(e) => onTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); stage.current?.focus(); } }} className="mx-0 max-w-list font-reading font-semibold max-md:max-w-36" />
            <Menu trigger={<IconButton label="Board menu"><DotsThreeIcon weight="bold" /></IconButton>} list={[{ label: "About this board", icon: <InfoIcon />, onSelect: () => router.push(`/e/${id}?about=1`) }, { label: "History", icon: <ClockCounterClockwiseIcon />, onSelect: () => router.push(`/e/${id}/history`) }, "divider", { label: "Move to trash", icon: <TrashIcon />, danger: true, onSelect: onTrash }]} /></div>
          <div data-panel role="toolbar" aria-label="Steps" className={cx(float, "flex")}><Tooltip label="Undo" keys="Ctrl Z" side="bottom"><IconButton label="Undo" disabled={!past.back.length} onClick={() => setPast(undo)}><ArrowCounterClockwiseIcon /></IconButton></Tooltip><Tooltip label="Redo" keys="Ctrl Shift Z" side="bottom"><IconButton label="Redo" disabled={!past.ahead.length} onClick={() => setPast(redo)}><ArrowClockwiseIcon /></IconButton></Tooltip></div>
          <div data-panel role="toolbar" aria-label="View" className={cx(float, "ml-auto flex")}>
            <Tooltip label={truth ? "Hide what’s already true" : "Show what’s already true"} side="bottom"><IconButton label="Known connections" aria-pressed={truth} onClick={() => { setTruth(!truth); if (shownTruth) setLine(null); }}><GraphIcon /></IconButton></Tooltip>
            <Tooltip label="Zoom out" keys="−" side="bottom"><IconButton label="Zoom out" className="max-md:hidden" onClick={() => zoom(0.8)}><MinusIcon /></IconButton></Tooltip><Tooltip label="Zoom in" keys="+" side="bottom"><IconButton label="Zoom in" className="max-md:hidden" onClick={() => zoom(1.25)}><PlusIcon /></IconButton></Tooltip><Tooltip label="Show all of it" keys="0" side="bottom"><IconButton label="Show all of it" onClick={fit}><CornersOutIcon /></IconButton></Tooltip>
          </div>
        </div>
        <div className="flex min-h-0 grow items-start max-md:items-end max-md:justify-center">
          <div data-panel role="toolbar" aria-label="Add to the board" className={cx(float, "flex flex-col max-md:flex-row")}>
            <Tooltip label="Note" keys="N" side="right"><IconButton label="Add a note" onClick={() => write(middle(), false)}><NoteIcon /></IconButton></Tooltip><Tooltip label="Page" keys="P" side="right"><IconButton label="Add a page" onClick={() => setAsking({ what: "page" })}><FilePlusIcon /></IconButton></Tooltip><Tooltip label="Picture" keys="I" side="right"><IconButton label="Add a picture" onClick={() => setAsking({ what: "picture" })}><ImageIcon /></IconButton></Tooltip>
            <Tooltip label="Line" keys="L" side="right"><IconButton label="Draw a line" aria-pressed={Boolean(joining)} disabled={d.cards.length < 2} onClick={connect}><LineSegmentIcon /></IconButton></Tooltip>
          </div>
        </div>
        <p id="board-hint" role="status" className={joining ? cx(float, "self-center px-3 py-2 text-ui-sm text-muted") : "sr-only"}>{joining ? (joining.source ? "Now choose what it leads to. Escape stops." : "Choose where the line starts. Escape stops.") : ""}</p>
        {!joining && !editing && (drawn || shownTruth || chosen.length > 0) && <div data-panel className={cx(float, "max-w-full animate-rise-in self-center", drawn || shownTruth ? "w-aside md:w-dialog" : "flex flex-wrap items-center gap-1 p-1")}>
          {drawn ? <IdeaPanel key={drawn.id} line={drawn} from={ends(drawn)[0]} to={ends(drawn)[1]} fresh={Boolean(line?.fresh)} onLabel={(label) => apply((x) => b.changeLine(x, drawn.id, label), `label-${drawn.id}`)} onDelete={drop} onReal={(r, back, name) => makeReal(drawn, r, back, name)} onDone={() => { setLine(null); stage.current?.focus({ preventScroll: true }); }} />
            : shownTruth ? <RealPanel links={shownTruth.links} names={pageName} onRemove={(l) => void unmake(l)} />
            : <>
              {chosen.length > 1 && <span className="px-3 text-ui-sm text-muted">{chosen.length} chosen</span>}
              {chosen.every((c) => c.t === "note") && <div role="group" aria-label="Color" className="flex">{accents.map((a) => <button key={a.value} type="button" aria-label={a.label} title={a.label} aria-pressed={chosen.every((c) => c.t === "note" && (c.accent ?? "faint") === a.value)} data-accent={a.value} onClick={() => apply((x) => ({ ...x, cards: x.cards.map((c) => (c.t === "note" && sel.has(c.id) ? { ...c, accent: a.value } : c)) }))} className="group/dot grid size-8 place-items-center rounded-control max-md:size-touch"><span className="size-4 rounded-full border-2 border-accent bg-accent-soft group-aria-pressed/dot:bg-accent" /></button>)}</div>}
              {one?.t === "note" && <Button size="sm" look="quiet" onClick={() => edit(one.id)}>Write</Button>}
              {one?.t === "note" && <Button size="sm" look="quiet" onClick={() => setAsking({ what: "become", id: one.id, start: one.text.trim().split("\n")[0].slice(0, 80) })}><SparkleIcon aria-hidden className="size-4" />Make it a page</Button>}
              {one?.t === "page" && known.get(one.entryId) && <Button asChild size="sm" look="quiet"><Link href={`/e/${one.entryId}`}><ArrowSquareOutIcon aria-hidden className="size-4" />Open</Link></Button>}
              {chosen.length <= 2 && d.cards.length > 1 && <Button size="sm" look="quiet" onClick={connect}><LineSegmentIcon aria-hidden className="size-4" />{chosen.length === 2 ? "Draw a line between them" : "Draw a line"}</Button>}
              <Tooltip label="Copy" keys="Ctrl D"><IconButton label="Make a copy" onClick={again}><CopySimpleIcon /></IconButton></Tooltip><Tooltip label="Take off the board" keys="Del"><IconButton label="Take off the board" onClick={drop}><TrashIcon /></IconButton></Tooltip>
            </>}
        </div>}
      </div>

      <div data-panel className="contents">
        <PagePicker open={asking?.what === "page"} onOpenChange={(o) => { if (!o) setAsking(null); }} title="Add a page" exclude={[id]} onPick={(e) => addPages([e.id])} />
        <MediaPicker open={asking?.what === "picture"} onOpenChange={(o) => { if (!o) setAsking(null); }} kind="image" multiple onPick={(files) => void addPictures(files)} />
        {asking?.what === "become" && <PagePicker open onOpenChange={(o) => { if (!o) setAsking(null); }} title="Which page is this?" start={asking.start} exclude={[id]} onPick={(e) => { const note = asking.id; apply((x) => b.noteToPage(x, note, e, boxes.get(note)?.h ?? 0)); choose([note]); }} />}
      </div>
    </div>
  );
}
