"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Switch } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { MediaPicker } from "@/components/world/media-picker";
import { cloudKinds, hulls, lookKinds, markers, plainPath, type Look, type LookKind, type Marker, type PathLook, type PathStyle } from "@/lib/map";
import { useMap } from "./context";
import { ColorInput, Range } from "./parts";

const list = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
/** How something looks. `value` is what shows now; only what's changed here is kept. */
export function LookForm({ value: l, onChange, small }: { value: Look; onChange: (patch: Partial<Look>) => void; /** Only what makes sense for a change over time */ small?: boolean }) {
  const [picking, setPicking] = useState(false), cloud = cloudKinds.includes(l.kind);
  return (
    <>
      <Field label="Looks like">{(c) => <Select {...c} value={l.kind} onValueChange={(v) => onChange({ kind: v as LookKind })} options={list(lookKinds)} />}</Field>
      {l.kind === "ship" && <Field label="Hull">{(c) => <Select {...c} value={l.hull ?? "hauler"} onValueChange={(v) => onChange({ hull: v as Look["hull"] })} options={list(hulls)} />}</Field>}
      <ColorInput label="Color" value={l.color} onChange={(color) => { if (color) onChange({ color }); }} />
      <Range label="Size" value={l.size} min={0.1} max={cloud ? 40 : 8} step={0.05} onChange={(size) => onChange({ size: Math.min(200, Math.max(0.05, size)) })} />
      <Range label="Glow" value={l.glow} min={0} max={3} onChange={(glow) => onChange({ glow: Math.min(3, glow) })} />
      {cloud && <Range label="Thickness" value={l.density ?? 1} min={0.1} max={3} onChange={(density) => onChange({ density: Math.min(3, Math.max(0.1, density)) })} />}
      {!cloud && !small && <Switch label="Rings" checked={Boolean(l.rings)} onCheckedChange={(rings) => onChange({ rings })} />}
      {!small && ["star", "planet", "moon"].includes(l.kind) && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setPicking(true)}>{l.image ? "Change its surface" : "Use a picture as its surface"}</Button>{l.image && <Button size="sm" look="quiet" onClick={() => onChange({ image: null })}>Remove it</Button>}</div>}
      <MediaPicker open={picking} onOpenChange={setPicking} kind="image" onPick={([image]) => onChange({ image })} />
    </>
  );
}

const samples: Record<string, string> = { brass: "text-brass", teal: "text-teal", violet: "text-violet", ember: "text-ember", pale: "text-pale", danger: "text-danger", faint: "text-faint", text: "text-text" };
/** A short piece of the line, as it will be drawn. */
export const PathSample = ({ look: p }: { look: PathLook }) => <svg aria-hidden viewBox="0 0 48 8" className={`h-2 w-12 shrink-0 ${samples[p.color] ?? ""}`} style={p.color.startsWith("#") ? { color: p.color } : undefined}><line x1="2" x2="46" y1="4" y2="4" stroke="currentColor" strokeLinecap="round" strokeWidth={Math.min(5, 1 + p.width * 10)} strokeDasharray={p.gap ? `${Math.max(0.1, p.dash * 6)} ${p.gap * 6 + 2}` : undefined} /></svg>;

/** Makes or changes a path style. Every path that uses it follows. */
export function StyleDialog({ style, onClose, onMade }: { style: PathStyle | null; onClose: () => void; onMade?: (id: string) => void }) {
  const { store, s } = useMap(), [name, setName] = useState(style?.name ?? ""), [look, setLook] = useState<PathLook>(() => { if (!style) return plainPath; const { id: _, name: __, ...rest } = style; return rest; }), set = (p: Partial<PathLook>) => setLook((l) => ({ ...l, ...p })), used = style ? s.objects.filter((o) => o.styleId === style.id).length : 0;
  const save = () => { const id = style?.id ?? crypto.randomUUID(); store.do({ op: "style.put", id, name: name.trim(), look }); onMade?.(id); onClose(); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={style ? "Path style" : "New path style"} description={used ? `${used === 1 ? "1 path uses" : `${used} paths use`} this style.` : undefined}
      footer={<>{style && <Button look="quiet" className="mr-auto" onClick={() => { store.do({ op: "style.remove", id: style.id }); onClose(); }}>Remove style</Button>}<Button look="primary" disabled={!name.trim()} onClick={save}>{style ? "Save style" : "Add style"}</Button></>}>
      <div className="grid gap-4">
        <Field label="Name">{(c) => <Input {...c} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <div className="grid h-12 place-items-center rounded-control border bg-canvas"><PathSample look={look} /></div>
        <ColorInput label="Color" value={look.color} onChange={(color) => { if (color) set({ color }); }} />
        <Range label="Width" value={look.width} min={0.02} max={1} step={0.01} onChange={(width) => set({ width: Math.min(5, Math.max(0.01, width)) })} />
        <Range label="Gaps" value={look.gap} min={0} max={5} onChange={(gap) => set({ gap, dash: gap && !look.dash ? 0.5 : look.dash })} />
        {look.gap > 0 && <Range label="Dashes" value={look.dash} min={0.05} max={5} onChange={(dash) => set({ dash })} />}
        <Range label="Glow" value={look.glow} min={0} max={3} onChange={(glow) => set({ glow: Math.min(3, glow) })} />
        <Range label="Flow" value={look.flow} min={-5} max={5} step={0.1} onChange={(flow) => set({ flow: Math.min(5, Math.max(-5, flow)) })} />
        <Field label="Travelling along it">{(c) => <Select {...c} value={look.marker} onValueChange={(v) => set({ marker: v as Marker })} options={list(markers)} />}</Field>
      </div>
    </Dialog>
  );
}
