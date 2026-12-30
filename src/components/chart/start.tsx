"use client";

import { ArrowLeftIcon, ImageIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { MediaPicker } from "@/components/world/media-picker";
import { useToast } from "@/components/ui/toast";
import { fileUrl } from "@/lib/api";
import { addItems, chartKinds, newDrawing, type ChartKind, type Drawing, type Item, type Point } from "@/lib/chart";
import { ChartPicture } from "./art";

const words: Record<ChartKind, string> = { world: "Seas, lands and borders", region: "Hills, roads and towns", city: "Streets, walls and quarters", interior: "Rooms on a grid", deck: "Decks and compartments on a grid" };
const none = new Map(), base = { rough: 0, soft: 0, opacity: 1, width: 5, smooth: false, shore: false, edge: null, texture: "none" as const };
/** A tiny made-up sketch of each kind, drawn by the same code as real maps. */
function sketch(kind: ChartKind): Drawing {
  const d = newDrawing(kind), area = (id: string, points: Point[], more: object): Item => ({ id: `${kind}-${id}`, t: "area", points, ink: "land", ...base, ...more }), line = (id: string, points: Point[], style: "road" | "river" | "wall", ink: string, width: number): Item => ({ id: `${kind}-${id}`, t: "line", points, ink, style, smooth: style !== "wall", rough: 0, width, opacity: 1 }), sym = (id: string, at: Point, symbol: string, size = 170): Item => ({ id: `${kind}-${id}`, t: "symbol", at, symbol, file: null, size, turn: 0, ink: "chalk" });
  const room = (id: string, x: number, y: number, w: number, h: number, ink: string, texture: string) => area(id, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { ink, texture, edge: "chalk", width: 14 });
  const items: Record<ChartKind, Item[]> = {
    world: [area("a", [[260, 380], [760, 220], [1020, 520], [840, 980], [420, 1040]], { rough: 0.8, shore: true, edge: "night" }), area("b", [[1280, 300], [1720, 420], [1660, 880], [1340, 760]], { rough: 0.8, shore: true, edge: "night", ink: "sand", texture: "dunes" }), area("c", [[1100, 1040], [1320, 1000], [1300, 1200], [1120, 1180]], { rough: 0.8, shore: true, edge: "night", ink: "forest" })],
    region: [area("a", [[80, 120], [900, 60], [820, 700], [200, 800]], { ink: "forest", texture: "trees", soft: 40, smooth: true }), line("r", [[1500, 0], [1200, 500], [1350, 900], [1000, 1400]], "river", "shallow", 44), line("p", [[0, 1100], [700, 960], [1250, 720], [2000, 640]], "road", "sand", 26), sym("m", [1650, 300], "mountain", 330), sym("t", [760, 900], "town", 240)],
    city: [area("w", [[0, 1050], [2000, 850], [2000, 1400], [0, 1400]], { ink: "shallow", texture: "waves" }), ...([[260, 220, 380, 260], [760, 200, 300, 380], [1200, 240, 420, 240], [280, 600, 360, 260], [1220, 580, 300, 220]] as const).map(([x, y, w, h], n) => room(`b${n}`, x, y, w, h, "rock", "none")), line("s", [[120, 540], [1900, 530]], "road", "sand", 34), sym("f", [1760, 420], "tower", 260)],
    interior: [room("a", 300, 250, 700, 900, "wood", "planks"), room("b", 1000, 250, 700, 450, "stone", "tiles"), room("c", 1000, 700, 700, 450, "stone", "tiles"), sym("t", [650, 700], "round", 260), sym("s", [1500, 900], "stairs", 220), sym("k", [1350, 470], "table", 240)],
    deck: [area("h", [[200, 700], [600, 260], [1500, 260], [1850, 560], [1850, 840], [1500, 1140], [600, 1140]], { ink: "rock", texture: "plates", edge: "chalk", width: 16 }), line("w", [[800, 260], [800, 1140]], "wall", "chalk", 18), line("x", [[1300, 260], [1300, 1140]], "wall", "chalk", 18), sym("c", [520, 700], "console", 230), sym("e", [1560, 700], "engine", 300), sym("g", [1050, 700], "hatch", 200)],
  };
  return { ...addItems(d, d.layers[0].id, items[kind]), scale: { ...d.scale, on: false }, compass: { ...d.compass, on: false } };
}

export function StartMap({ id, onStart }: { id: string; onStart: (d: Drawing) => void }) {
  const toast = useToast(), [open, setOpen] = useState(false), kinds = useMemo(() => (Object.keys(chartKinds) as ChartKind[]).map((k) => ({ k, d: sketch(k) })), []);
  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-12">
      <Link href={`/e/${id}`} className="inline-flex min-h-8 items-center gap-2 text-ui-sm text-muted transition-colors hover:text-text"><ArrowLeftIcon aria-hidden className="size-4" />Back to the page</Link>
      <h2 className="mt-4 font-display text-display-sm font-semibold">What is this a map of?</h2><p className="mt-2 max-w-measure text-ui text-muted">This sets the first layers, ground and symbols. You can change all of it later.</p>
      <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {kinds.map(({ k, d }) => <li key={k}><button type="button" onClick={() => onStart(newDrawing(k))} className="group block w-full overflow-hidden rounded-card border bg-panel text-left shadow-lit transition-colors hover:border-brass"><ChartPicture d={d} pins={none} label="" className="pointer-events-none block w-full border-b" /><span className="block p-4"><span className="block font-reading text-ui font-semibold transition-colors group-hover:text-brass">{chartKinds[k]}</span><span className="text-ui-sm text-muted">{words[k]}</span></span></button></li>)}
        <li className="grid"><div className="grid content-center justify-items-start gap-3 rounded-card border border-dashed p-6"><ImageIcon aria-hidden className="size-8 text-brass" /><p className="text-ui-sm text-muted">Already have a map picture? Put it underneath, then add labels and pins on top.</p><Button onClick={() => setOpen(true)}>Start from a picture</Button></div></li>
      </ul>
      <MediaPicker open={open} onOpenChange={setOpen} kind="image" onPick={([file]) => {
        if (!file) return; const img = new Image(), d = newDrawing("region");
        img.onload = () => { const k = 2400 / Math.max(img.naturalWidth || 100, img.naturalHeight || 100), w = Math.max(100, Math.round((img.naturalWidth || 100) * k)), h = Math.max(100, Math.round((img.naturalHeight || 100) * k)); onStart({ ...d, size: [w, h], ground: { ...d.ground, file }, scale: { ...d.scale, on: false, at: [80, h - 80] }, compass: { ...d.compass, on: false, at: [w - 140, h - 140] } }); };
        img.onerror = () => toast({ title: "That picture couldn’t be opened", error: true }); img.src = fileUrl(file);
      }} />
    </div>
  );
}
