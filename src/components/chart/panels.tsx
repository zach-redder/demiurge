"use client";

import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeSlashIcon, ImageIcon, LockSimpleIcon, LockSimpleOpenIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, type ReactNode } from "react";
import { Group, NumberField, Range } from "@/components/map/parts";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Field, Input, SearchInput, Switch, Textarea } from "@/components/ui/inputs";
import { Tooltip } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { Picture } from "@/components/ui/picture";
import { MediaPicker } from "@/components/world/media-picker";
import { addLayer, chartFonts, chartKinds, changeLayer, inks, lineStyles, removeLayer, shiftLayer, textures, type Area, type ChartKind, type Drawing, type Image, type Ink, type Item, type Label, type Layer, type Line, type Pin, type Point, type Symbol } from "@/lib/chart";
import { areaLooks, lineLooks, symbols, symbolsFor } from "@/lib/chart-symbols";
import { colorOf, SymbolMark, type PinLooks } from "./art";

const options = <K extends string>(o: Record<K, string>) => (Object.entries(o) as [K, string][]).map(([value, label]) => ({ value, label }));

export function InkInput({ label, value, onChange, none }: { label: string; value: Ink | null; onChange: (i: Ink) => void; none?: { label: string; pick: () => void } }) {
  const own = value?.startsWith("#") ? value : null;
  return (
    <fieldset>
      <legend className="mb-2 text-ui-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1">
        {none && <button type="button" aria-pressed={value === null} onClick={none.pick} className="h-6 rounded-control px-2 text-ui-xs text-muted transition-colors hover:text-text aria-pressed:bg-raised aria-pressed:text-text max-md:h-touch">{none.label}</button>}
        {Object.entries(inks).map(([k, name]) => <button key={k} type="button" aria-label={name} title={name} aria-pressed={value === k} onClick={() => onChange(k)} className="grid size-8 place-items-center rounded-control border border-transparent transition-colors hover:border-control aria-pressed:border-brass max-md:size-touch"><span className="size-6 rounded-control border" style={{ background: colorOf(k) }} /></button>)}
        <label className={cx("flex h-8 items-center gap-2 rounded-control px-2 text-ui-xs text-muted hover:text-text max-md:h-touch", own && "bg-raised text-text")}>
          <input type="color" aria-label={`${label}: any color`} value={own ?? "#" + "808080"} onChange={(e) => onChange(e.target.value)} className="size-5 cursor-pointer appearance-none rounded-control border-0 bg-transparent p-0" />Mix
        </label>
      </div>
    </fieldset>
  );
}
const Looks = ({ label, children }: { label: string; children: ReactNode }) => <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">{children}</div>;
const lookButton = "grid gap-1 rounded-control border bg-raised p-1 text-ui-xs text-muted transition-colors hover:border-control hover:text-text aria-pressed:border-brass aria-pressed:text-text";
const suited = <T extends { for: ChartKind[] }>(list: T[], kind: ChartKind) => [...list.filter((l) => l.for.includes(kind)), ...list.filter((l) => !l.for.includes(kind))];

function AreaPanel({ v, set, kind }: { v: Area; set: (p: Partial<Area>) => void; kind: ChartKind }) {
  return (
    <>
      <Looks label="Ready-made areas">{suited(areaLooks, kind).map(({ label, for: _, ...l }) => <button key={label} type="button" aria-pressed={v.ink === l.ink && v.texture === l.texture && v.shore === l.shore && v.edge === l.edge} onClick={() => set(l)} className={lookButton}><span className="block h-6 rounded-control border" style={{ background: colorOf(l.ink) }} />{label}</button>)}</Looks>
      <InkInput label="Fill" value={v.ink} onChange={(ink) => set({ ink })} />
      <Field label="Texture">{(c) => <Select id={c.id} value={v.texture} onValueChange={(x) => set({ texture: x as Area["texture"] })} options={options(textures)} />}</Field>
      <Range label="Ragged edge" value={v.rough} min={0} max={1} onChange={(rough) => set({ rough })} />
      <Range label="Soft edge" value={v.soft} min={0} max={120} step={1} onChange={(soft) => set({ soft })} />
      <Group title="Outline and more">
        <InkInput label="Outline" value={v.edge} onChange={(edge) => set({ edge })} none={{ label: "None", pick: () => set({ edge: null }) }} />
        {v.edge && <Range label="Outline width" value={v.width} min={0} max={30} step={0.5} onChange={(width) => set({ width })} />}
        <Range label="Strength" value={v.opacity} min={0.05} max={1} onChange={(opacity) => set({ opacity })} />
        <Switch label="Round the corners" checked={v.smooth} onCheckedChange={(smooth) => set({ smooth })} />
        <Switch label="Shallows around it" checked={v.shore} onCheckedChange={(shore) => set({ shore })} />
      </Group>
    </>
  );
}
function LinePanel({ v, set, kind }: { v: Line; set: (p: Partial<Line>) => void; kind: ChartKind }) {
  return (
    <>
      <Looks label="Ready-made lines">{suited(lineLooks, kind).map(({ label, for: _, ...l }) => <button key={label} type="button" aria-pressed={v.style === l.style} onClick={() => set(l)} className={lookButton}><span className="grid h-6 place-items-center"><span className="block h-1 w-full rounded-full" style={{ background: colorOf(l.ink) }} /></span>{label}</button>)}</Looks>
      <Field label="Style">{(c) => <Select id={c.id} value={v.style} onValueChange={(x) => set({ style: x as Line["style"] })} options={options(lineStyles)} />}</Field>
      <InkInput label="Color" value={v.ink} onChange={(ink) => set({ ink })} />
      <Range label="Width" value={v.width} min={1} max={60} step={0.5} onChange={(width) => set({ width })} />
      <Range label="Wander" value={v.rough} min={0} max={1} onChange={(rough) => set({ rough })} />
      <Range label="Strength" value={v.opacity} min={0.05} max={1} onChange={(opacity) => set({ opacity })} />
      <Switch label="Round the corners" checked={v.smooth} onCheckedChange={(smooth) => set({ smooth })} />
    </>
  );
}
function SymbolPanel({ v, set, kind, files }: { v: Symbol; set: (p: Partial<Symbol>) => void; kind: ChartKind; files: string[] }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), list = symbolsFor(kind).filter(([, s]) => s.label.toLowerCase().includes(q.trim().toLowerCase())), own = [...new Set([...(v.file ? [v.file] : []), ...files])];
  const cell = "grid aspect-square place-items-center rounded-control border bg-raised p-1 transition-colors hover:border-control aria-pressed:border-brass";
  return (
    <>
      <SearchInput aria-label="Find a symbol" placeholder="Find a symbol" value={q} onChange={(e) => setQ(e.target.value)} />
      <div role="group" aria-label="Symbols" tabIndex={0} className="relative grid max-h-menu grid-cols-6 gap-1 overflow-y-auto max-md:grid-cols-5">{list.map(([k, s]) => <button key={k} type="button" aria-label={s.label} title={s.label} aria-pressed={!v.file && v.symbol === k} onClick={() => set({ symbol: k, file: null })} className={cell}><svg aria-hidden viewBox="-26 -26 52 52" className="size-full"><SymbolMark name={k} ink={v.file ? "chalk" : v.ink} /></svg></button>)}{!list.length && <p className="col-span-full text-ui-sm text-muted">No symbol has that name.</p>}</div>
      <div><h3 className="mb-2 text-ui-sm font-medium">Your own</h3><div className="flex flex-wrap gap-1">{own.map((f) => <button key={f} type="button" aria-label="Your own symbol" aria-pressed={v.file === f} onClick={() => set({ file: f })} className={cx(cell, "size-12")}><Picture id={f} alt="" className="size-full object-contain" /></button>)}<Button data-edits size="sm" look="quiet" onClick={() => setOpen(true)}><PlusIcon aria-hidden className="size-4" />Use a picture</Button></div></div>
      <MediaPicker open={open} onOpenChange={setOpen} kind="image" onPick={([file]) => set({ file })} />
      {!v.file && <InkInput label="Color" value={v.ink} onChange={(ink) => set({ ink })} />}
      <Range label="Size" value={v.size} min={10} max={300} step={1} onChange={(size) => set({ size })} />
      <Range label="Turn" value={v.turn} min={0} max={359} step={1} onChange={(turn) => set({ turn })} />
    </>
  );
}
function LabelPanel({ v, set, brush }: { v: Label; set: (p: Partial<Label>) => void; brush: boolean }) {
  return (
    <>
      {!brush && <Field label="Words">{(c) => (v.curve ? <Input {...c} data-words value={v.text} maxLength={500} onChange={(e) => set({ text: e.target.value })} /> : <Textarea {...c} data-words rows={2} value={v.text} maxLength={500} onChange={(e) => set({ text: e.target.value })} />)}</Field>}
      <div role="group" aria-label="Letters" className="grid grid-cols-3 gap-2">{options(chartFonts).map((f) => <button key={f.value} type="button" aria-pressed={v.font === f.value} onClick={() => set({ font: f.value })} className={cx(lookButton, "py-2 text-ui", f.value === "display" ? "font-display" : f.value === "reading" ? "font-reading" : "font-ui")}>{f.label}</button>)}</div>
      <InkInput label="Color" value={v.ink} onChange={(ink) => set({ ink })} />
      <Range label="Size" value={v.size} min={8} max={300} step={1} onChange={(size) => set({ size })} />
      <Range label="Space between letters" value={v.spacing} min={-5} max={80} step={0.5} onChange={(spacing) => set({ spacing })} />
      <Switch label="Slanted" checked={v.italic} onCheckedChange={(italic) => set({ italic })} />
      {!brush && <Switch label="Follow a curve" checked={Boolean(v.curve)} onCheckedChange={(on) => { const w = Math.max(80, v.text.length * (v.size * 0.65 + v.spacing)), [x, y] = v.at; set(on ? { curve: [[x - w / 2, y + w / 8], [x, y - w / 12], [x + w / 2, y + w / 8]], text: v.text.replace(/\n/g, " ") } : { curve: null }); }} />}
      {!brush && !v.curve && <Range label="Turn" value={v.turn} min={0} max={359} step={1} onChange={(turn) => set({ turn })} />}
      {(brush || v.curve) && <p className="text-ui-xs text-muted">{brush ? "Click to write straight, or drag to draw the curve the words follow." : "Edit its points to bend the curve."}</p>}
    </>
  );
}
function PinPanel({ v, set, pins, onRepin }: { v: Pin; set: (p: Partial<Pin>) => void; pins: PinLooks; onRepin?: () => void }) {
  return <>{onRepin && <div className="flex items-center justify-between gap-3 text-ui-sm"><span className="min-w-0 truncate">{pins.get(v.entryId)?.title ?? "Missing page"}</span><Button size="sm" onClick={onRepin}>Change the page</Button></div>}<Switch label="Show the name" checked={v.named} onCheckedChange={(named) => set({ named })} /><Range label="Size" value={v.size} min={16} max={160} step={1} onChange={(size) => set({ size })} /></>;
}
const PicturePanel = ({ v, set }: { v: Image; set: (p: Partial<Image>) => void }) => <><Range label="Strength" value={v.opacity} min={0.05} max={1} onChange={(opacity) => set({ opacity })} /><Range label="Turn" value={v.turn} min={0} max={359} step={1} onChange={(turn) => set({ turn })} /></>;

/** The look of one thing, or of the next one that will be drawn (`brush`). */
export function LookPanel({ v, set, d, pins, files, brush, onRepin }: { v: Item; set: (p: Partial<Item>) => void; d: Drawing; pins: PinLooks; files: string[]; brush: boolean; onRepin?: () => void }) {
  switch (v.t) {
    case "area": return <AreaPanel v={v} set={set} kind={d.kind} />;
    case "line": return <LinePanel v={v} set={set} kind={d.kind} />;
    case "symbol": return <SymbolPanel v={v} set={set} kind={d.kind} files={files} />;
    case "label": return <LabelPanel v={v} set={set} brush={brush} />;
    case "pin": return <PinPanel v={v} set={set} pins={pins} onRepin={onRepin} />;
    case "picture": return <PicturePanel v={v} set={set} />;
  }
}

export const nameOf = (i: Item, pins: PinLooks) => { switch (i.t) { case "area": return areaLooks.find((l) => l.ink === i.ink && l.texture === i.texture)?.label ?? "Area"; case "line": return lineStyles[i.style]; case "symbol": return i.file ? "Your own symbol" : (symbols[i.symbol]?.label ?? "Symbol"); case "label": return `“${i.text || "Empty"}”`; case "pin": return pins.get(i.entryId)?.title || "Pin"; case "picture": return "Picture"; } };

const MANY = 200;
export function LayersPanel({ d, change, active, setActive, sel, choose, pins }: { d: Drawing; change: (f: (d: Drawing) => Drawing, run?: string) => void; active: string | null; setActive: (id: string | null) => void; sel: ReadonlySet<string>; choose: (id: string, add: boolean) => void; pins: PinLooks }) {
  const [open, setOpen] = useState<string | null>(null), top = [...d.layers].reverse();
  const row = (l: Layer, n: number) => (
    <li key={l.id} className={cx("rounded-control border bg-raised", active === l.id && "border-brass")}>
      <div className="flex items-center pl-1">
        <Tooltip label={l.hidden ? "Show" : "Hide"}><IconButton label={`${l.hidden ? "Show" : "Hide"} ${l.name}`} onClick={() => change((x) => changeLayer(x, l.id, { hidden: !l.hidden }))}>{l.hidden ? <EyeSlashIcon /> : <EyeIcon />}</IconButton></Tooltip>
        <input aria-label={`Name of ${l.name}`} value={l.name} maxLength={120} onChange={(e) => change((x) => changeLayer(x, l.id, { name: e.target.value }), `name-${l.id}`)} className={cx("h-8 min-w-0 grow rounded-control border border-transparent bg-transparent px-2 text-ui-sm transition-colors hover:border-line focus:border-control max-md:h-touch", l.hidden && "text-faint")} />
        <Tooltip label={l.locked ? "Unlock" : "Lock"}><IconButton label={`${l.locked ? "Unlock" : "Lock"} ${l.name}`} aria-pressed={l.locked} onClick={() => change((x) => changeLayer(x, l.id, { locked: !l.locked }))}>{l.locked ? <LockSimpleIcon /> : <LockSimpleOpenIcon />}</IconButton></Tooltip>
        <button type="button" aria-expanded={open === l.id} aria-label={`More about ${l.name}`} onClick={() => setOpen(open === l.id ? null : l.id)} className="h-control rounded-control px-3 text-ui-xs tabular-nums text-muted transition-colors hover:text-text max-md:h-touch">{l.items.length}</button>
      </div>
      {open === l.id && (
        <div className="grid gap-3 border-t p-3">
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" look={active === l.id ? "primary" : "secondary"} aria-pressed={active === l.id} onClick={() => setActive(active === l.id ? null : l.id)}>Draw on this layer</Button>
            <IconButton label={`Move ${l.name} up`} disabled={n === 0} onClick={() => change((x) => shiftLayer(x, l.id, 1))}><ArrowUpIcon /></IconButton><IconButton label={`Move ${l.name} down`} disabled={n === top.length - 1} onClick={() => change((x) => shiftLayer(x, l.id, -1))}><ArrowDownIcon /></IconButton>
            <IconButton label={`Delete ${l.name}`} disabled={d.layers.length === 1} onClick={() => { if (active === l.id) setActive(null); change((x) => removeLayer(x, l.id)); }}><TrashIcon /></IconButton>
          </div>
          <Range label="Strength" value={l.opacity} min={0} max={1} onChange={(opacity) => change((x) => changeLayer(x, l.id, { opacity }), `fade-${l.id}`)} />
          {l.items.length > 0 && <ul aria-label={`On ${l.name}`} tabIndex={0} className="relative max-h-menu overflow-y-auto">{l.items.slice(-MANY).reverse().map((i) => <li key={i.id}><button type="button" aria-pressed={sel.has(i.id)} disabled={l.locked || l.hidden} onClick={(e) => choose(i.id, e.shiftKey)} className="flex min-h-8 w-full items-center truncate rounded-control px-2 text-left text-ui-sm text-muted transition-colors hover:bg-overlay hover:text-text disabled:opacity-50 aria-pressed:bg-overlay aria-pressed:text-brass max-md:min-h-touch">{nameOf(i, pins)}</button></li>)}{l.items.length > MANY && <li className="px-2 py-1 text-ui-xs text-faint">And {l.items.length - MANY} below these. Choose those on the map.</li>}</ul>}
        </div>
      )}
    </li>
  );
  return <><ol className="grid grid-cols-1 gap-2">{top.map(row)}</ol><Button data-edits size="sm" onClick={() => change((x) => { const [next] = addLayer(x, "New layer"); return next; })}><PlusIcon aria-hidden className="size-4" />Add a layer</Button><p className="text-ui-xs text-muted">The top of the list is the top of the map. New things go to the layer that suits them, unless you choose one.</p></>;
}

export function MapPanel({ d, change, onGround, snap, setSnap }: { d: Drawing; change: (f: (d: Drawing) => Drawing, run?: string) => void; onGround: () => void; snap: boolean; setSnap: (on: boolean) => void }) {
  const set = (p: Partial<Drawing>, run?: string) => change((x) => ({ ...x, ...p }), run);
  return (
    <>
      <Field label="Kind">{(c) => <Select id={c.id} value={d.kind} onValueChange={(v) => set({ kind: v as ChartKind })} options={options(chartKinds)} />}</Field>
      <Group title="Ground" open>
        <InkInput label="Color" value={d.ground.ink} onChange={(ink) => set({ ground: { ...d.ground, ink } }, "ground")} />
        {!d.ground.file && <Field label="Texture">{(c) => <Select id={c.id} value={d.ground.texture} onValueChange={(v) => set({ ground: { ...d.ground, texture: v as Drawing["ground"]["texture"] } })} options={options(textures)} />}</Field>}
        <div className="flex flex-wrap gap-2"><Button size="sm" onClick={onGround}><ImageIcon aria-hidden className="size-4" />{d.ground.file ? "Change the picture" : "Use a picture"}</Button>{d.ground.file && <Button size="sm" look="quiet" onClick={() => set({ ground: { ...d.ground, file: null } })}>Remove it</Button>}</div>
        <div className="grid grid-cols-2 gap-3">{(["Width", "Height"] as const).map((label, i) => <NumberField key={label} label={label} value={d.size[i]} min={100} max={20_000} step={50} onChange={(n) => set({ size: d.size.map((x, k) => (k === i ? n : x)) as Point }, `size-${i}`)} />)}</div>
      </Group>
      <Group title="Grid" open={d.grid.on}><Switch label="Show the grid" checked={d.grid.on} onCheckedChange={(on) => set({ grid: { ...d.grid, on } })} /><NumberField label="Square size" value={d.grid.step} min={5} max={5000} step={5} onChange={(step) => set({ grid: { ...d.grid, step } }, "grid")} /><Switch label="Snap to the grid" checked={snap} onCheckedChange={setSnap} /></Group>
      <Group title="Scale bar"><Switch label="Show it" checked={d.scale.on} onCheckedChange={(on) => set({ scale: { ...d.scale, on } })} /><Field label="It says">{(c) => <Input {...c} value={d.scale.label} maxLength={120} onChange={(e) => set({ scale: { ...d.scale, label: e.target.value } }, "scale")} />}</Field><Range label="Length" value={d.scale.length} min={40} max={d.size[0]} step={5} onChange={(length) => set({ scale: { ...d.scale, length } }, "scale-length")} /><Spot value={d.scale.at} size={d.size} onChange={(at) => set({ scale: { ...d.scale, at } }, "scale-at")} /></Group>
      <Group title="Compass"><Switch label="Show it" checked={d.compass.on} onCheckedChange={(on) => set({ compass: { ...d.compass, on } })} /><Field label="The top is called">{(c) => <Input {...c} value={d.compass.label} maxLength={40} onChange={(e) => set({ compass: { ...d.compass, label: e.target.value } }, "compass")} />}</Field><Range label="Size" value={d.compass.size} min={40} max={600} step={5} onChange={(size) => set({ compass: { ...d.compass, size } }, "compass-size")} /><Range label="Turn" value={d.compass.turn} min={0} max={359} step={1} onChange={(turn) => set({ compass: { ...d.compass, turn } }, "compass-turn")} /><Spot value={d.compass.at} size={d.size} onChange={(at) => set({ compass: { ...d.compass, at } }, "compass-at")} /></Group>
    </>
  );
}
const Spot = ({ value, size, onChange }: { value: Point; size: Point; onChange: (p: Point) => void }) => <>{(["From the left", "From the top"] as const).map((label, i) => <Range key={label} label={label} value={value[i]} min={0} max={size[i]} step={5} onChange={(n) => onChange(value.map((x, k) => (k === i ? n : x)) as Point)} />)}</>;

