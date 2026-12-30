"use client";

import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowsOutIcon, CompassIcon, CubeIcon, DownloadSimpleIcon, EyeIcon, HammerIcon, ListBulletsIcon, MinusIcon, PauseIcon, PlayIcon, PlusIcon, PrinterIcon, SquareIcon, StackIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { keptWork, usePresenting } from "@/components/world/presenting";
import { useCallback, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button, IconButton } from "@/components/ui/button";
import { cx, type Accent } from "@/components/ui/cx";
import { EmptyState, ErrorState, SaveIndicator } from "@/components/ui/feedback";
import { Switch } from "@/components/ui/inputs";
import { Menu, Tooltip } from "@/components/ui/overlays";
import { Combobox, Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { useShell, useWorld } from "@/components/world/context";
import { PagePicker } from "@/components/world/page-picker";
import { messageOf } from "@/lib/api";
import { compose, type Kinds } from "@/lib/compose";
import { movedBy, openView as wholeMap, plainPath, type Camera, type MapObject, type Shape, type Vec, type ViewData } from "@/lib/map";
import { curve, distance } from "@/lib/space";
import type { MapData } from "@/server/world/map";
import { MapCard } from "./card";
import { MapCtx, useMap, type Chosen, type MapValue, type Tool } from "./context";
import { Inspector } from "./inspector";
import { Guides, Layers, Views } from "./panels";
import { NumberInput } from "./parts";
import { Places } from "./places";
import { MapScene, type Handle, type Hit } from "./scene";
import { MapStore } from "./store";
import { keepTime, TimeBar } from "./time-bar";

type Panel = "places" | "layers" | "views" | "guides";
const panels: { value: Panel; label: string; Glyph: typeof CubeIcon }[] = [{ value: "places", label: "Places", Glyph: ListBulletsIcon }, { value: "layers", label: "Layers", Glyph: StackIcon }, { value: "views", label: "Views", Glyph: EyeIcon }, { value: "guides", label: "Guides", Glyph: CompassIcon }];
const shapes: Record<Shape, string> = { body: "A place", path: "A path", region: "A region" }, REMEMBER = "demiurge:map";
/** What a page is usually drawn as. The owner can choose otherwise while adding it. */
const shapeFor = (key: string | null | undefined): Shape => (key === "region" ? "region" : key === "path" || key === "line" || key === "journey" ? "path" : "body");
type Kept = { view?: ViewData; viewId?: string | null; camera?: Camera; flat?: boolean };
const remembered = (): Kept => { try { return (JSON.parse(localStorage.getItem(REMEMBER) ?? "null") as Kept | null) ?? {}; } catch { return {}; } };
const chooseTool: Tool = { kind: "choose" };
const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox]") !== null;

export function MapViewer({ data, goTo: first, view: asked }: { data: MapData; goTo: string | null; /** A saved view named in the address */ view: string | null }) {
  const presenting = usePresenting(), toast = useToast(), { types, calendar, lookOf } = useWorld(), { slot } = useShell(), [start] = useState(remembered);
  const [store] = useState(() => new MapStore(data, { fetch: (u, i) => fetch(u, i), store: keptWork(presenting), readOnly: presenting, now: () => Date.now(), wait: (f, ms) => setTimeout(f, ms), typeLook: (id) => types.find((t) => t.id === id)?.mapLook ?? null, refused: (m) => toast({ title: "That change to the map wasn’t kept", description: m, error: true }) }));
  const s = useSyncExternalStore(store.subscribe, store.snapshot), kinds = useMemo<Kinds>(() => new Map(types.map((t) => [t.id, { key: t.key ?? "", mapLook: t.id in s.looks ? s.looks[t.id] : t.mapLook, accent: t.accent }])), [types, s.looks]);
  const [scene, setScene] = useState<MapScene | null>(null), [failed, setFailed] = useState(false), [flat, setFlat] = useState(Boolean(start.flat)), [still, setStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [loose, setLoose] = useState<ViewData>({ ...wholeMap, ...start.view }), [viewId, setViewId] = useState<string | null>(data.views.some((v) => v.id === asked) ? asked : start.viewId ?? null), saved = s.views.find((v) => v.id === viewId), view = saved?.data ?? loose, liveView = saved ? viewId : null;
  const [at, setMoment] = useState<number | null>(null), [chosen, setChosen] = useState<Chosen | null>(null), [panel, setPanel] = useState<Panel | null>(null), [building, setBuilding] = useState(false), [tool, setTool] = useState<Tool>(chooseTool), [adding, setAdding] = useState(false), [hover, setHover] = useState<{ label: string; x: number; y: number } | null>(null);
  const [plane, setPlane] = useState({ height: 0, snap: true }), [held, setHeld] = useState<{ id: string; at: Vec } | null>(null);

  const entries = useMemo(() => new Map(s.entries.map((e) => [e.id, e])), [s.entries]), objects = useMemo(() => new Map(s.objects.map((o) => [o.id, o])), [s.objects]);
  const entryOf = useCallback((id: string) => entries.get(id), [entries]), objectOf = useCallback((id: string) => objects.get(id), [objects]);
  const model = useMemo(() => compose(s, kinds, calendar, view, liveView, at), [s, kinds, calendar, view, liveView, at]);
  const chosenObject = chosen ? objects.get(chosen.id) : undefined;

  const setView = (patch: Partial<ViewData>) => { if (saved) store.do({ op: "view.put", id: saved.id, name: saved.name, data: { ...saved.data, ...patch } }); else setLoose((v) => ({ ...v, ...patch })); };
  const openView = (id: string | null) => { setViewId(id); const camera = store.state.views.find((v) => v.id === id)?.data.camera; if (camera) scene?.setCamera(camera); };
  const setAt = (n: number | null) => { setMoment(n); if (n !== null) keepTime(n); };
  const choose = (c: Chosen | null, fly = false) => { setChosen(c); setHeld(null); setHover(null); if (c && fly) scene?.flyTo(c.id); };
  const find = (entryId: string): Chosen | null => { const hit = [...model.bodies, ...model.movers, ...model.regions, ...model.paths].find((x) => x.entryId === entryId); return hit ? { id: hit.id, entryId } : null; };
  const goTo = (entryId: string) => { const c = find(entryId); if (c) choose(c, true); return Boolean(c); };

  /* Building */
  const shape = (entryId: string) => shapeFor(kinds.get(store.state.entries.find((e) => e.id === entryId)?.typeId ?? "")?.key);
  const put = (entryId: string, o: Partial<MapObject> & { shape: Shape }) => {
    const id = crypto.randomUUID(); store.do({ op: "object.add", id, entryId, at: [0, 0, 0], ...(liveView && building && onlyHere ? { viewId: liveView } : {}), ...o } as never);
    setTool(chooseTool); choose({ id, entryId }); return id;
  };
  const [onlyHere, setOnlyHere] = useState(false);
  const add = (t: Extract<Tool, { kind: "add" }>, spot: Vec) => { if (t.shape === "region") put(t.entryId, { shape: "region", region: { draw: "cloud", from: "shape", reach: 5, blobs: [{ id: crypto.randomUUID(), at: spot, r: 6 }] } }); else put(t.entryId, { shape: "body", at: spot }); };
  const finishPath = () => {
    if (tool.kind !== "draw") return;
    if (tool.points.length < 2) return setTool(chooseTool);
    const points = tool.points.map((p) => ({ id: "id" in p ? (p as { id: string }).id : crypto.randomUUID(), at: p.at, ...(p.on ? { on: p.on } : {}) }));
    if (tool.objectId) { store.do({ op: "object.save", id: tool.objectId, patch: { points } }); setTool(chooseTool); } else put(tool.entryId, { shape: "path", points, styleId: s.styles[0]?.id ?? null });
  };
  /** Saves a new position, on the state change that decides it now, or on the object itself. */
  const settle = (id: string, to: Vec) => { const o = store.state.objects.find((x) => x.id === id); if (!o) return; const change = movedBy(calendar, entries.get(o.entryId)?.times ?? {}, o.states, at); store.do({ op: "object.save", id, patch: change ? { states: { ...o.states, [change]: { ...o.states[change], at: to } } } : { at: to } }); };

  const click = useEffectEvent((hit: Hit | null, spot: Vec | null) => {
    if (tool.kind === "add") { if (spot) add(tool, spot); return; }
    if (tool.kind === "draw") { const on = hit?.kind === "body" ? hit.id : undefined, to = on ? scene?.positionOf(on) : spot; if (to && (!on || tool.points.at(-1)?.on !== on)) setTool({ ...tool, points: [...tool.points, { at: [...to] as Vec, ...(on ? { on } : {}) }] }); return; }
    if (tool.kind === "ball") { const o = objects.get(tool.objectId); if (spot && o?.region) { store.do({ op: "object.save", id: o.id, patch: { region: { ...o.region, from: "shape", blobs: [...o.region.blobs, { id: crypto.randomUUID(), at: spot, r: o.region.blobs.at(-1)?.r ?? 6 }] } } }); setTool(chooseTool); } return; }
    choose(hit && { id: hit.id, entryId: hit.entryId });
  });
  const double = useEffectEvent((hit: Hit) => { if (tool.kind === "choose") choose({ id: hit.id, entryId: hit.entryId }, true); else if (tool.kind === "draw") finishPath(); });
  const over = useEffectEvent((hit: Hit | null, x: number, y: number) => { const label = hit && (model.bodies.find((b) => b.id === hit.id) ?? model.movers.find((m) => m.id === hit.id) ?? model.paths.find((p) => p.id === hit.id) ?? model.regions.find((r) => r.id === hit.id))?.label; setHover(label ? { label, x, y } : null); });
  const dropped = useEffectEvent((id: string, to: Vec, done: boolean) => { if (done) { setHeld(null); settle(id, to); } else if (hover) setHover(null); });
  const gripped = useEffectEvent((handle: string, to: Vec, done: boolean) => {
    const o = chosenObject; if (!o) return;
    if (handle === "height") { const up = o.parentId ? scene?.positionOf(o.parentId) : null; if (!done) scene?.hold(o.id, to); else settle(o.id, (up ? to.map((n, i) => Math.round((n - up[i]) * 100) / 100) : to) as Vec); return; }
    if (!done) return setHeld({ id: handle, at: to });
    setHeld(null);
    if (o.shape === "region" && o.region) return store.do({ op: "object.save", id: o.id, patch: { region: { ...o.region, blobs: o.region.blobs.map((b) => (b.id === handle ? { ...b, at: to } : b)) } } });
    // Let go on a place, and the path runs through it from then on.
    const near = model.bodies.map((b) => ({ id: b.id, far: distance(scene?.positionOf(b.id) ?? [1e9, 0, 0], to) - b.look.size / 2 })).sort((a, b) => a.far - b.far)[0], on = near && near.far < 0.4 ? near.id : undefined;
    store.do({ op: "object.save", id: o.id, patch: { points: o.points.map((p) => (p.id === handle ? { id: p.id, at: to, ...(on ? { on } : {}) } : p)) } });
  });
  const looked = useEffectEvent(() => { setHover((h) => (h ? null : h)); });

  /* The scene */
  const [handlers] = useState(() => ({ hover: (() => {}) as (h: Hit | null, x: number, y: number) => void, click: (() => {}) as (h: Hit | null, p: Vec | null, shift: boolean) => void, double: (() => {}) as (h: Hit) => void, drag: (() => {}) as (id: string, at: Vec, done: boolean) => void, handle: (() => {}) as (id: string, at: Vec, done: boolean) => void, camera: () => {} }));
  const mount = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    let made: MapScene;
    try { made = new MapScene(el, { hover: (...a) => handlers.hover(...a), click: (...a) => handlers.click(...a), double: (h) => handlers.double(h), drag: (...a) => handlers.drag(...a), handle: (...a) => handlers.handle(...a), camera: () => handlers.camera() }); } catch { setFailed(true); return; }
    setScene(made); return () => { setScene(null); made.dispose(); };
  }, [handlers]);
  useEffect(() => { Object.assign(handlers, { hover: over, click: (h: Hit | null, p: Vec | null) => click(h, p), double, drag: dropped, handle: gripped, camera: looked }); }, [handlers]);
  useEffect(() => {
    if (!scene) return;
    const all = new Map<string, Pick<MapObject, "parentId" | "orbit">>([...s.ghosts.map((g) => [g.id, g] as const), ...s.objects.map((o) => [o.id, o] as const)]);
    scene.setParents(new Map([...all].map(([id, o]) => [id, o.parentId]))); scene.setOrbiting(new Set([...all].flatMap(([id, o]) => (o.orbit ? [id] : [])))); scene.show(model, all);
  }, [scene, model, s.objects, s.ghosts]);
  const opened = useEffectEvent((sc: MapScene) => { const c = first ? find(first) : null; sc.fit(false); if (start.camera && !c) sc.setCamera(start.camera, false); if (flat) sc.setFlat(true); if (c) { queueMicrotask(() => setChosen(c)); sc.flyTo(c.id); } else if (first) toast({ title: "That page isn’t on the map yet", description: "Choose Build, then Add, to give it a place." }); });
  useEffect(() => { if (scene) opened(scene); }, [scene]);
  useEffect(() => { scene?.setFlat(flat); }, [scene, flat]);
  useEffect(() => { scene?.setStill(still); }, [scene, still]);
  useEffect(() => { scene?.select(chosen?.id ?? null); }, [scene, chosen, model]);
  useEffect(() => { scene?.work({ building, height: plane.height, snap: plane.snap }); }, [scene, building, plane, model]);
  // Lines being drawn or changed, and the points to hold them by.
  useEffect(() => {
    if (!scene) return;
    const o = building && tool.kind === "choose" ? chosenObject : undefined, where = (p: { at: Vec; on?: string }) => (p.on && scene.positionOf(p.on)) || p.at, look = (o?.styleId && s.styles.find((x) => x.id === o.styleId)) || { ...plainPath, color: "brass" };
    let handles: Handle[] = [], line: Vec[] = [];
    if (tool.kind === "draw") line = tool.points.length > 1 ? curve(tool.points.map(where)).line : [];
    else if (o?.shape === "path") { handles = o.points.map((p, i) => ({ id: p.id, at: held?.id === p.id ? held.at : where(p), label: `Point ${i + 1}`, kind: "point" })); if (held) line = curve(handles.map((h) => h.at)).line; }
    else if (o?.shape === "region" && o.region?.from === "shape") handles = o.region.blobs.map((b, i) => ({ id: b.id, at: held?.id === b.id ? held.at : b.at, label: `Ball ${i + 1}`, kind: "point" }));
    else if (o?.shape === "body" && !o.orbit) { const p = scene.positionOf(o.id); if (p) handles = [{ id: "height", at: p, label: "Height", kind: "height" }]; }
    scene.setHandles(handles); scene.draft(line.length ? { line, look } : null);
  }, [scene, building, tool, chosenObject, held, s.styles, model]);

  /* Remembering, saving and keys */
  useEffect(() => { store.start(); const back = () => store.retry(), seen = () => { if (document.visibilityState === "visible" && !store.waiting) void store.reload(); }; window.addEventListener("online", back); document.addEventListener("visibilitychange", seen); return () => { window.removeEventListener("online", back); document.removeEventListener("visibilitychange", seen); }; }, [store]);
  const keep = useEffectEvent(() => { try { localStorage.setItem(REMEMBER, JSON.stringify({ view: loose, viewId, flat, camera: scene?.getCamera() } satisfies Kept)); } catch { /* Private windows may refuse */ } });
  useEffect(() => { const t = setInterval(keep, 2000); window.addEventListener("pagehide", keep); return () => { clearInterval(t); window.removeEventListener("pagehide", keep); }; }, []);
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (typing(e)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (building && mod && !e.altKey && (k === "z" || k === "y")) { e.preventDefault(); if (k === "y" || e.shiftKey) store.redo(); else store.undo(); return; }
    if (mod || e.altKey) return;
    if (e.key === "Escape") { if (tool.kind !== "choose") setTool(chooseTool); else choose(null); }
    if (tool.kind === "draw" && e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); finishPath(); }
    if (tool.kind === "draw" && e.key === "Backspace") { e.preventDefault(); setTool({ ...tool, points: tool.points.slice(0, -1) }); }
  });
  useEffect(() => { const on = (e: KeyboardEvent) => key(e); window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); }, []);
  const steer = (e: React.KeyboardEvent) => {
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, a = arrows[e.key];
    if (a) { e.preventDefault(); if (e.shiftKey) scene?.slide(...a); else scene?.turn(...a); } else if (e.key === "+" || e.key === "=") scene?.zoom(1.25); else if (e.key === "-") scene?.zoom(0.8); else if (e.key === "Home") scene?.fit();
  };
  const picture = async (print: boolean) => {
    if (!scene) return;
    try {
      const url = URL.createObjectURL(await scene.picture());
      if (!print) { const a = document.createElement("a"); a.href = url; a.download = "map.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); return; }
      const frame = document.createElement("iframe"); frame.hidden = true; document.body.append(frame); const img = frame.contentDocument!.createElement("img"); img.style.width = "100%"; img.onload = () => { frame.contentWindow!.print(); setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 1000); }; frame.contentDocument!.body.append(img); img.src = url;
    } catch (e) { toast({ title: "The picture wasn’t made", description: messageOf(e), error: true }); }
  };

  const look = (entryId: string): { icon: string; accent: Accent; name: string } => { const e = entries.get(entryId), person = s.people.find((p) => p.id === entryId); return lookOf(e ?? person ?? { typeId: "" }); };
  const value: MapValue = { store, s, scene, model, kinds, calendar, view, viewId: liveView, setView, openView, at, setAt, chosen, choose, goTo, building, tool, setTool, entryOf, objectOf, look };
  const empty = !s.objects.length && !model.movers.length && !building, naming = "entryId" in tool ? entries.get(tool.entryId)?.title || "it" : "";
  if (failed) return <div className="mx-auto grid max-w-page gap-6 p-4 md:p-12"><ErrorState title="The 3D map can’t be drawn here">This browser has no 3D graphics available. Try another browser, or turn on hardware acceleration in its settings. Everything on the map is listed below.</ErrorState><ul className="grid gap-1">{s.objects.map((o) => <li key={o.id}><a href={`/e/${o.entryId}`} className="text-ui-sm hover:text-brass">{entries.get(o.entryId)?.title || "Untitled"}</a></li>)}</ul></div>;
  const float = "pointer-events-auto rounded-card border bg-panel shadow-overlay";
  // On a phone, an open panel needs the room more than the tools do.
  const busy = (panel || chosen) && "max-md:hidden";
  return (
    <MapCtx value={value}>
      {slot && createPortal(<SaveIndicator state={store.status} />, slot)}
      <div className="relative h-map overflow-hidden bg-canvas">
        <div ref={mount} role="application" aria-label="Map. Arrow keys turn, Shift and arrow keys move, plus and minus zoom, Home shows everything. Everything on it is also in the Places list." tabIndex={0} onKeyDown={steer} className={cx("absolute inset-0 -outline-offset-2", tool.kind !== "choose" && "cursor-crosshair")} data-map />
        {hover && tool.kind === "choose" && <p aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-control border bg-overlay px-2 py-1 text-ui-xs shadow-overlay" style={{ transform: `translate(${Math.round(hover.x + 14)}px, ${Math.round(hover.y + 14)}px)` }}>{hover.label}</p>}

        <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 p-3">
          <div className="flex flex-wrap items-start gap-2">
            <div role="toolbar" aria-label="Panels" className={cx(float, "flex")}>{panels.map((p) => <Tooltip key={p.value} label={p.label} side="bottom"><IconButton label={p.label} aria-pressed={panel === p.value} onClick={() => setPanel(panel === p.value ? null : p.value)}><p.Glyph /></IconButton></Tooltip>)}</div>
            {s.views.length > 0 && <div className={cx(float, "w-menu max-md:hidden")}><Select aria-label="View" value={liveView ?? "open"} onValueChange={(v) => openView(v === "open" ? null : v)} options={[{ value: "open", label: "The whole map" }, ...s.views.map((v) => ({ value: v.id, label: v.name }))]} /></div>}
            <div data-edits className={cx(float, "flex")}><Tooltip label="Build" side="bottom"><IconButton label="Build" aria-pressed={building} onClick={() => { setBuilding(!building); setTool(chooseTool); }}><HammerIcon /></IconButton></Tooltip>
              {building && <><Button data-edits look="quiet" onClick={() => setAdding(true)}><PlusIcon aria-hidden className="size-4" />Add</Button><Tooltip label="Undo" keys="Ctrl Z" side="bottom"><IconButton label="Undo" disabled={!store.canUndo} onClick={() => store.undo()}><ArrowCounterClockwiseIcon /></IconButton></Tooltip><Tooltip label="Redo" keys="Ctrl Shift Z" side="bottom"><IconButton label="Redo" disabled={!store.canRedo} onClick={() => store.redo()}><ArrowClockwiseIcon /></IconButton></Tooltip></>}</div>
            {building && <div className={cx(float, "flex flex-wrap items-center gap-3 px-3 text-ui-sm", busy)}><Switch label="Place on a level" checked={plane.snap} onCheckedChange={(snap) => setPlane((p) => ({ ...p, snap }))} />{plane.snap && <div className="flex items-center gap-2 py-1"><span aria-hidden className="text-muted">at height</span><div className="w-16"><NumberInput label="Height of the level" step={1} value={plane.height} onChange={(height) => setPlane((p) => ({ ...p, height }))} /></div></div>}{liveView && <Switch label="Add only to this view" checked={onlyHere} onCheckedChange={setOnlyHere} />}</div>}
            <div role="toolbar" aria-label="Camera" className={cx(float, "ml-auto flex max-md:flex-wrap", busy)}>
              <Tooltip label="Zoom out" side="bottom"><IconButton label="Zoom out" className="max-md:hidden" onClick={() => scene?.zoom(0.7)}><MinusIcon /></IconButton></Tooltip><Tooltip label="Zoom in" side="bottom"><IconButton label="Zoom in" className="max-md:hidden" onClick={() => scene?.zoom(1.4)}><PlusIcon /></IconButton></Tooltip>
              <Tooltip label="Show everything" side="bottom"><IconButton label="Show everything" onClick={() => scene?.fit()}><ArrowsOutIcon /></IconButton></Tooltip>
              <Tooltip label={flat ? "See it in 3D" : "Flat chart"} side="bottom"><IconButton label="Flat chart" aria-pressed={flat} onClick={() => setFlat(!flat)}>{flat ? <CubeIcon /> : <SquareIcon />}</IconButton></Tooltip>
              <Tooltip label={still ? "Let things move" : "Hold everything still"} side="bottom"><IconButton label="Hold everything still" aria-pressed={still} onClick={() => setStill(!still)}>{still ? <PlayIcon /> : <PauseIcon />}</IconButton></Tooltip>
              <Menu align="end" trigger={<IconButton label="Take it out"><DownloadSimpleIcon /></IconButton>} list={[{ label: "Save as a picture", icon: <DownloadSimpleIcon />, onSelect: () => void picture(false) }, { label: "Print", icon: <PrinterIcon />, onSelect: () => void picture(true) }]} />
            </div>
          </div>

          {tool.kind !== "choose" && <div role="status" data-accent="brass" className={cx(float, "flex flex-wrap items-center gap-3 self-center border-accent-line px-3 py-2 text-ui-sm")}>
            {tool.kind === "add" ? <><span>Click where {naming} goes.</span><div className="w-menu"><Select aria-label="Drawn as" value={tool.shape} onValueChange={(v) => setTool(v === "path" ? { kind: "draw", entryId: tool.entryId, objectId: null, points: [] } : { ...tool, shape: v as Shape })} options={Object.entries(shapes).map(([value, label]) => ({ value, label }))} /></div><Button size="sm" onClick={() => add(tool, scene ? (scene.getCamera().to.map((n) => Math.round(n * 100) / 100) as Vec) : [0, 0, 0])}>Put it in the middle</Button></>
              : tool.kind === "ball" ? <span>Click where the region reaches next.</span>
              : <><span>{tool.points.length < 2 ? `Click each spot ${naming} runs through. Click a place to tie it there.` : `${tool.points.length} points. Double-click a place or press Enter to finish.`}</span><PathStops /><Button size="sm" disabled={!tool.points.length} onClick={() => setTool({ ...tool, points: tool.points.slice(0, -1) })}>Back one</Button><Button size="sm" look="primary" disabled={tool.points.length < 2} onClick={finishPath}>Finish</Button></>}
            <Button size="sm" look="quiet" onClick={() => setTool(chooseTool)}>Cancel</Button>
          </div>}

          <div className="flex min-h-0 grow items-start gap-3 max-md:flex-col max-md:justify-end">
            {panel && <section aria-label={panels.find((p) => p.value === panel)!.label} className={cx(float, "flex max-h-full w-list animate-fade-in flex-col max-md:max-h-map-panel max-md:w-full", chosen && "max-md:hidden")}>
              <div className="flex shrink-0 items-center justify-between py-1 pl-4 pr-1"><h2 className="font-display text-section font-semibold">{panels.find((p) => p.value === panel)!.label}</h2><IconButton label="Close" onClick={() => setPanel(null)}><XIcon /></IconButton></div>
              <div tabIndex={-1} className="min-h-0 overflow-y-auto px-4 pb-4">{panel === "places" ? <Places /> : panel === "layers" ? <Layers /> : panel === "views" ? <Views /> : <Guides />}</div>
            </section>}
            {empty && <div className="pointer-events-auto mx-auto self-center"><EmptyState icon="planet" title="This space is empty" action={<Button data-edits look="primary" onClick={() => { setBuilding(true); setAdding(true); }}><PlusIcon aria-hidden className="size-4" />Place the first thing</Button>}>Put a star, a world or anything else you’ve written about into space, then draw the ways between them.</EmptyState></div>}
            {chosen && <div key={chosen.id} className={cx(float, "ml-auto max-h-full w-aside animate-fade-in overflow-y-auto px-4 pb-4 pt-1 max-md:max-h-map-panel max-md:w-full")}><MapCard key={chosen.entryId}>{building && chosenObject && <Inspector key={chosenObject.id} o={chosenObject} />}</MapCard></div>}
          </div>
          <div className={cx(float, "max-w-page self-center max-md:order-first", at !== null && "w-full", busy)}><TimeBar /></div>
        </div>
      </div>
      <PagePicker open={adding} onOpenChange={setAdding} title="What goes on the map?" onPick={(p) => void (async () => {
        const typeId = store.state.entries.find((e) => e.id === p.id)?.typeId ?? (await fetch(`/api/entries/${p.id}`).then((r) => r.json() as Promise<{ typeId?: string }>).catch(() => ({ typeId: undefined }))).typeId ?? "";
        store.know({ ...p, typeId }); const as = shape(p.id); setBuilding(true); setChosen(null); setTool(as === "path" ? { kind: "draw", entryId: p.id, objectId: null, points: [] } : { kind: "add", entryId: p.id, shape: as });
      })()} />
    </MapCtx>
  );
}

/** Adds a place to the path by name, for hands that don't use a mouse. */
function PathStops() {
  const { model, scene, tool, setTool } = useMap();
  if (tool.kind !== "draw" || !model.bodies.length) return null;
  const add = (on: string) => { const at = scene?.positionOf(on); if (at && tool.points.at(-1)?.on !== on) setTool({ ...tool, points: [...tool.points, { at: [...at] as Vec, on }] }); };
  return <div className="w-menu"><Combobox label="Add a place by name" placeholder="Add a place by name" empty="Nothing on the map has that name." value="" onChange={add} options={model.bodies.map((b) => ({ value: b.id, label: b.label || "Untitled" }))} /></div>;
}
