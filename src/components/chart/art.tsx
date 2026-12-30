"use client";

import { memo, useId, type ReactNode, type Ref, type SVGProps } from "react";
import { fileUrl } from "@/lib/api";
import { itemsIn, readable, pathOf, shapeOf, type Area, type Drawing, type Ink, type Item, type Label, type Layer, type Line, type Pin, type Symbol, type Texture } from "@/lib/chart";
import { symbols } from "@/lib/chart-symbols";

const accents = ["brass", "teal", "violet", "ember", "pale", "danger", "faint"];
export const colorOf = (ink: Ink) => (ink.startsWith("#") ? ink : `var(--color-${accents.includes(ink) ? ink : `ink-${ink}`})`);
const NIGHT = "var(--color-ink-night)", CHALK = "var(--color-ink-chalk)";
/** What a pin shows. The drawing itself only knows which page it stands for. */
export type PinLook = { title: string; accent: string };
export type PinLooks = ReadonlyMap<string, PinLook>;

/* Textures lie over an ink in light and dark strokes, so every texture works on every ink. */
const dark = { stroke: NIGHT, strokeOpacity: 0.38, fill: "none", strokeLinecap: "round" as const }, light = { stroke: CHALK, strokeOpacity: 0.16, fill: "none", strokeLinecap: "round" as const };
const patterns: Record<Exclude<Texture, "none">, { w: number; h: number; art: ReactNode; turn?: number }> = {
  waves: { w: 84, h: 44, art: <path {...light} strokeWidth="2" d="M6 12q8 -7 16 0t16 0M48 34q8 -7 16 0t16 0" /> },
  grass: { w: 56, h: 48, art: <><path {...dark} strokeWidth="2" d="M8 18l-3 -8M10 18v-10M12 18l3 -8M36 42l-3 -8M38 42v-10M40 42l3 -8" /><path {...light} strokeWidth="1.5" d="M30 12l2 -5M52 30l2 -5" /></> },
  trees: { w: 52, h: 48, art: <><path d="M12 20L4 20L12 4L20 20ZM38 44L30 44L38 28L46 44Z" fill={NIGHT} fillOpacity="0.42" /><path {...light} strokeWidth="1.5" d="M12 4L20 20M38 28L46 44M32 12l4 -8l4 8" /></> },
  reeds: { w: 60, h: 40, art: <><path {...light} strokeWidth="2" d="M4 16h18M34 34h18" /><path {...dark} strokeWidth="2" d="M9 13v-8M14 13v-10M19 13v-7M39 31v-8M44 31v-10M49 31v-7" /></> },
  dunes: { w: 90, h: 46, art: <><path {...dark} strokeWidth="2" d="M4 18q18 -16 36 0M50 40q18 -16 36 0" /><path {...light} strokeWidth="1.5" d="M8 22q14 -10 28 0M54 44q14 -10 28 0" /></> },
  dots: { w: 36, h: 36, art: <path d="M8 8h.01M26 26h.01M27 7h.01M9 27h.01" {...dark} strokeWidth="3.5" /> },
  hatch: { w: 14, h: 14, turn: 45, art: <path {...light} strokeOpacity={0.3} strokeWidth="3" d="M0 7H14" /> },
  cracks: { w: 88, h: 76, art: <><path {...dark} strokeWidth="2" d="M4 12l14 6l8 -8l16 12l-4 14M18 18l-2 14M52 50l12 -8l16 6M64 42l2 -14" /><path {...light} strokeWidth="1.5" d="M8 56l12 4l8 10M66 8l12 8" /></> },
  planks: { w: 120, h: 40, art: <path {...dark} strokeWidth="2" d="M0 1H120M0 21H120M30 1V21M90 21V41" /> },
  tiles: { w: 50, h: 50, art: <path {...dark} strokeWidth="2" d="M0 1H50M1 0V50" /> },
  plates: { w: 100, h: 100, art: <><path {...dark} strokeWidth="2.5" d="M0 1H100M1 0V100" /><path {...light} strokeWidth="4" d="M10 10h.01M90 10h.01M10 90h.01M90 90h.01" /></> },
};

type Ids = { texture: (t: Texture) => string; blur: (n: number) => string; curve: (id: string) => string };
const AreaArt = ({ i, ids }: { i: Area; ids: Ids }) => {
  const d = shapeOf(i), blur = i.soft ? `url(#${ids.blur(i.soft)})` : undefined;
  return (
    <g opacity={i.opacity}>
      {i.shore && [[56, 0.14], [34, 0.2], [16, 0.34]].map(([w, o]) => <path key={w} d={d} fill="none" stroke="var(--color-ink-shallow)" strokeWidth={w} strokeOpacity={o} strokeLinejoin="round" />)}
      <path d={d} fill={colorOf(i.ink)} filter={blur} />
      {i.texture !== "none" && <path d={d} fill={`url(#${ids.texture(i.texture)})`} />}
      {i.edge && i.width > 0 && <path d={d} fill="none" stroke={colorOf(i.edge)} strokeWidth={i.width} strokeLinejoin="round" />}
    </g>
  );
};
const LineArt = ({ i }: { i: Line }) => {
  const d = shapeOf(i), w = i.width, stroke = { d, fill: "none", stroke: colorOf(i.ink), strokeWidth: w, strokeLinejoin: "round" as const, strokeLinecap: "round" as const }, under = <path {...stroke} stroke={NIGHT} strokeOpacity={0.55} strokeWidth={w + 4} />;
  return (
    <g opacity={i.opacity}>
      {i.style === "road" && <>{under}<path {...stroke} /></>}
      {i.style === "track" && <path {...stroke} strokeDasharray={`${w * 3} ${w * 2.5}`} />}
      {i.style === "river" && <><path {...stroke} stroke={NIGHT} strokeOpacity={0.4} strokeWidth={w + 3} /><path {...stroke} /><path {...stroke} stroke={CHALK} strokeOpacity={0.14} strokeWidth={w / 3} /></>}
      {i.style === "border" && <><path {...stroke} strokeOpacity={0.24} strokeWidth={w * 3.5} /><path {...stroke} strokeLinecap="butt" strokeDasharray={`${w * 5} ${w * 1.6} ${w} ${w * 1.6}`} /></>}
      {i.style === "route" && <path {...stroke} strokeDasharray={`0 ${w * 2.2}`} />}
      {i.style === "wall" && <><path {...stroke} strokeLinejoin="miter" strokeLinecap="square" stroke={NIGHT} strokeWidth={w + 5} /><path {...stroke} strokeLinejoin="miter" strokeLinecap="square" /></>}
    </g>
  );
};
export const SymbolMark = ({ name, ink }: { name: string; ink: Ink }) => { const s = symbols[name] ?? symbols.landmark, c = colorOf(ink); return <>{s.body && <path d={s.body} fill={NIGHT} stroke={c} strokeWidth="2.5" strokeLinejoin="round" />}{s.ink && <path d={s.ink} fill={c} fillRule="evenodd" />}</>; };
const SymbolArt = ({ i }: { i: Symbol }) => <g transform={`translate(${i.at[0]} ${i.at[1]}) rotate(${i.turn}) scale(${i.size / 48})`}>{i.file ? <image href={fileUrl(i.file)} x="-24" y="-24" width="48" height="48" /> : <SymbolMark name={i.symbol} ink={i.ink} />}</g>;
const LabelArt = ({ i, ids }: { i: Label; ids: Ids }) => {
  const type: SVGProps<SVGTextElement> = { textAnchor: "middle", fontSize: i.size, fill: colorOf(i.ink), stroke: NIGHT, strokeOpacity: 0.72, strokeWidth: i.size / 7, strokeLinejoin: "round", paintOrder: "stroke", style: { fontFamily: `var(--font-${i.font})`, fontStyle: i.italic ? "italic" : undefined, letterSpacing: i.spacing, fontWeight: i.font === "display" ? 600 : 500 } };
  if (i.curve && i.curve.length > 1) return <g><path id={ids.curve(i.id)} d={pathOf(readable(i.curve), { smooth: true })} fill="none" /><text {...type}><textPath href={`#${ids.curve(i.id)}`} startOffset="50%">{i.text}</textPath></text></g>;
  const lines = i.text.split("\n");
  return <text {...type} transform={`translate(${i.at[0]} ${i.at[1]}) rotate(${i.turn})`}>{lines.map((l, n) => <tspan key={n} x="0" y={(n - (lines.length - 1) / 2) * i.size * 1.2 + i.size * 0.35}>{l || " "}</tspan>)}</text>;
};
const PinArt = ({ i, look }: { i: Pin; look: PinLook | undefined }) => {
  const c = `var(--color-${look?.accent ?? "faint"})`, k = i.size / 40;
  return (
    <g transform={`translate(${i.at[0]} ${i.at[1]}) scale(${k})`}>
      <path d="M0 0C-4 -9 -13 -15 -13 -25A13 13 0 0 1 13 -25C13 -15 4 -9 0 0Z" fill={c} stroke={NIGHT} strokeWidth="2.5" strokeLinejoin="round" /><circle cy="-25" r="5" fill={NIGHT} />
      {i.named && <text y="17" textAnchor="middle" fontSize="16" fill={CHALK} stroke={NIGHT} strokeOpacity="0.8" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" style={{ fontFamily: "var(--font-ui)", fontWeight: 600 }}>{look ? look.title || "Untitled" : "Missing page"}</text>}
    </g>
  );
};
const ItemArt = memo(function ItemArt({ i, ids, look }: { i: Item; ids: Ids; look?: PinLook }) {
  switch (i.t) {
    case "area": return <AreaArt i={i} ids={ids} />;
    case "line": return <LineArt i={i} />;
    case "symbol": return <SymbolArt i={i} />;
    case "label": return <LabelArt i={i} ids={ids} />;
    case "pin": return <PinArt i={i} look={look} />;
    case "picture": return <image href={fileUrl(i.file)} x={-i.w / 2} y={-i.h / 2} width={i.w} height={i.h} opacity={i.opacity} preserveAspectRatio="none" transform={`translate(${i.at[0]} ${i.at[1]}) rotate(${i.turn})`} />;
  }
});
/** Something wider than a thin line to take hold of. */
const Grip = ({ i, reach }: { i: Item; reach: number }) => (i.t === "line" ? <path data-ui d={pathOf(i.points, { smooth: i.smooth })} fill="none" stroke="transparent" strokeWidth={Math.max(i.width, reach)} pointerEvents="stroke" /> : null);

const LayerArt = memo(function LayerArt({ l, ids, pins, reach, wrap }: { l: Layer; ids: Ids; pins: PinLooks; reach?: number; wrap?: (pin: Pin, art: ReactNode) => ReactNode }) {
  return (
    <g opacity={l.opacity} pointerEvents={reach !== undefined && l.locked ? "none" : undefined}>
      {l.items.map((i) => { const art = <ItemArt i={i} ids={ids} look={i.t === "pin" ? pins.get(i.entryId) : undefined} />; return i.t === "pin" && wrap ? <g key={i.id}>{wrap(i, art)}</g> : <g key={i.id} data-id={i.id}>{art}{reach !== undefined && <Grip i={i} reach={reach} />}</g>; })}
    </g>
  );
});

const Scale = ({ d }: { d: Drawing }) => {
  const { at: [x, y], length, label } = d.scale, part = length / 4;
  return <g transform={`translate(${x} ${y})`}>{[0, 1, 2, 3].map((n) => <rect key={n} x={n * part} width={part} height="10" fill={n % 2 ? NIGHT : CHALK} stroke={NIGHT} strokeWidth="2" />)}<rect width={length} height="10" fill="none" stroke={CHALK} strokeWidth="1.5" /><text y="-10" fontSize="24" fill={CHALK} stroke={NIGHT} strokeOpacity="0.72" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" style={{ fontFamily: "var(--font-reading)", fontWeight: 500 }}>{label}</text></g>;
};
const Compass = ({ d }: { d: Drawing }) => {
  const { at: [x, y], size, turn, label } = d.compass, half = (a: number, r: number, fill: string) => <g key={`${a}${fill}`} transform={`rotate(${a})`}><path d={`M0 ${-r}L6 -6L0 0Z`} fill={fill} stroke={CHALK} strokeWidth="1" strokeLinejoin="round" /><path d={`M0 ${-r}L-6 -6L0 0Z`} fill={fill === CHALK ? NIGHT : fill} stroke={CHALK} strokeWidth="1" strokeLinejoin="round" /></g>;
  return <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size / 100})`}><circle r="30" fill="none" stroke={CHALK} strokeWidth="1.5" strokeOpacity="0.7" /><circle r="26" fill="none" stroke={CHALK} strokeWidth="1" strokeOpacity="0.4" strokeDasharray="1 5.8" />{[45, 135, 225, 315].map((a) => half(a, 24, NIGHT))}{[90, 180, 270].map((a) => half(a, 40, CHALK))}{half(0, 40, "var(--color-brass)")}<text y="-46" textAnchor="middle" fontSize="20" fill={CHALK} stroke={NIGHT} strokeOpacity="0.72" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" style={{ fontFamily: "var(--font-display)", fontWeight: 600 }}>{label}</text></g>;
};

/** Everything a map shows, in the map's own units. The editor, the page, the small picture and the exported file all use this. */
export const ChartArt = memo(function ChartArt({ d, pins, reach, wrap }: { d: Drawing; pins: PinLooks; /** While editing: how wide thin lines are to the pointer */ reach?: number; wrap?: (pin: Pin, art: ReactNode) => ReactNode }) {
  const key = useId().replace(/[^\w-]/g, ""), [w, h] = d.size, all = d.layers.filter((l) => !l.hidden).flatMap((l) => l.items);
  const ids: Ids = idsFor(key), used = new Set<Texture>([d.ground.texture, ...all.flatMap((i) => (i.t === "area" ? [i.texture] : []))]), softs = new Set(all.flatMap((i) => (i.t === "area" && i.soft ? [i.soft] : [])));
  return (
    <>
      <defs>
        {[...used].map((t) => { if (t === "none") return null; const p = patterns[t]; return <pattern key={t} id={ids.texture(t)} width={p.w} height={p.h} patternUnits="userSpaceOnUse" patternTransform={p.turn ? `rotate(${p.turn})` : undefined}>{p.art}</pattern>; })}
        {[...softs].map((n) => <filter key={n} id={ids.blur(n)} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={n / 2} /></filter>)}
        <pattern id={`${key}-grid`} width={d.grid.step} height={d.grid.step} patternUnits="userSpaceOnUse"><path d={`M${d.grid.step} 0H0V${d.grid.step}`} fill="none" stroke={CHALK} strokeOpacity="0.2" strokeWidth="1.5" /></pattern>
        <clipPath id={`${key}-edge`}><rect width={w} height={h} /></clipPath>
      </defs>
      <g clipPath={`url(#${key}-edge)`}>
        <rect data-ground width={w} height={h} fill={colorOf(d.ground.ink)} />
        {d.ground.file ? <image href={fileUrl(d.ground.file)} width={w} height={h} preserveAspectRatio="xMidYMid slice" /> : d.ground.texture !== "none" && <rect width={w} height={h} fill={`url(#${ids.texture(d.ground.texture)})`} pointerEvents="none" />}
        {d.layers.map((l) => (l.hidden ? null : <LayerArt key={l.id} l={l} ids={ids} pins={pins} reach={reach} wrap={wrap} />))}
        <g pointerEvents="none">{d.grid.on && <rect width={w} height={h} fill={`url(#${key}-grid)`} />}{d.scale.on && <Scale d={d} />}{d.compass.on && <Compass d={d} />}</g>
      </g>
    </>
  );
});
const made = new Map<string, Ids>();
/** The same object for the same map, so an item that hasn't changed isn't drawn again. */
function idsFor(key: string) { let ids = made.get(key); if (!ids) { ids = { texture: (t) => `${key}-t-${t}`, blur: (n) => `${key}-b-${String(n).replace(".", "_")}`, curve: (id) => `${key}-c-${id}` }; made.set(key, ids); if (made.size > 200) made.delete(made.keys().next().value!); } return ids; }

/** The whole map as a still picture. */
export function ChartPicture({ d, pins, label, className, ref }: { d: Drawing; pins: PinLooks; label: string; className?: string; ref?: Ref<SVGSVGElement> }) {
  return <svg ref={ref} viewBox={`0 0 ${d.size[0]} ${d.size[1]}`} role="img" aria-label={label} className={className}><ChartArt d={d} pins={pins} /></svg>;
}
export const describe = (d: Drawing) => { const n = itemsIn(d).length; return n ? `${n} ${n === 1 ? "thing" : "things"} drawn` : "nothing drawn yet"; };
