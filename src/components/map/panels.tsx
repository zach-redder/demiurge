"use client";

import { CameraIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Field, Input, RadioGroup } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { canonFilters, EVENTS, GUIDES, JOURNEYS, LINES, openView, ownLayer, styleLayer, typeLayer, type CanonFilter, type Guide, type PathStyle, type ShipFilter, type Vec } from "@/lib/map";
import { useMap } from "./context";
import { PathSample, StyleDialog } from "./looks";
import { ColorInput, Group, NumberField, PlaceInput } from "./parts";

function NameDialog({ title, start, action, onClose, onSave }: { title: string; start: string; action: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(start), done = () => { if (name.trim()) { onSave(name.trim()); onClose(); } };
  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={title} footer={<Button look="primary" disabled={!name.trim()} onClick={done}>{action}</Button>}><form onSubmit={(e) => { e.preventDefault(); done(); }}><Field label="Name">{(c) => <Input {...c} autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field></form></Dialog>;
}

export function Layers() {
  const { s, store, kinds, view, setView, entryOf, look } = useMap(), [naming, setNaming] = useState<{ id: string; name: string } | "new" | null>(null), [style, setStyle] = useState<PathStyle | "new" | null>(null);
  const shows = (key: string) => !view.hiddenLayers.includes(key), toggle = (key: string) => setView({ hiddenLayers: shows(key) ? [...view.hiddenLayers, key] : view.hiddenLayers.filter((x) => x !== key) });
  const box = (key: string, label: string) => <Checkbox key={key} label={label} checked={shows(key)} onCheckedChange={() => toggle(key)} />;
  const used = new Map<string, string>(); for (const o of s.objects) { const e = entryOf(o.entryId); if (e?.typeId) used.set(e.typeId, look(o.entryId).name); } if (s.ships.length) { const e = entryOf(s.ships[0].id); if (e) used.set(e.typeId, look(e.id).name); }
  const roles = [...new Set(s.ships.map((x) => x.role).filter(Boolean))].sort(), owners = [...new Map(s.owners.map((o) => [o.id, o.title])).entries()], f = view.ships, picked = f.show === "role" ? `role:${f.role}` : f.show === "owner" ? `owner:${f.id}` : f.show;
  const filter = (v: string): ShipFilter => (v.startsWith("role:") ? { show: "role", role: v.slice(5) } : v.startsWith("owner:") ? { show: "owner", id: v.slice(6) } : v === "some" ? { show: "some", ids: [] } : { show: v as "all" | "none" });
  return (
    <div className="grid">
      <div className="grid gap-1 pb-4">{[...used].filter(([id]) => kinds.has(id)).sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => box(typeLayer(id), name))}{!used.size && <p className="text-ui-sm text-muted">Each kind of thing on the map gets a layer here.</p>}</div>
      <Group title="Path styles" open>
        <div className="grid gap-1">{s.styles.map((x) => <div key={x.id} className="flex items-center gap-2"><div className="min-w-0 grow">{box(styleLayer(x.id), x.name)}</div><PathSample look={x} /><IconButton label={`Edit the style ${x.name}`} className="size-8 max-md:size-touch" onClick={() => setStyle(x)}><PencilSimpleIcon /></IconButton></div>)}</div>
        <Button data-edits size="sm" className="justify-self-start" onClick={() => setStyle("new")}><PlusIcon aria-hidden className="size-4" />New style</Button>
      </Group>
      <Group title="Your layers" open>
        {s.layers.length > 0 && <div className="grid gap-1">{s.layers.map((l) => <div key={l.id} className="flex items-center gap-1"><div className="min-w-0 grow">{box(ownLayer(l.id), l.name)}</div><IconButton label={`Rename the layer ${l.name}`} className="size-8 max-md:size-touch" onClick={() => setNaming(l)}><PencilSimpleIcon /></IconButton><IconButton label={`Remove the layer ${l.name}`} className="size-8 max-md:size-touch" onClick={() => store.do({ op: "layer.remove", id: l.id })}><TrashIcon /></IconButton></div>)}</div>}
        <Button data-edits size="sm" className="justify-self-start" onClick={() => setNaming("new")}><PlusIcon aria-hidden className="size-4" />New layer</Button>
      </Group>
      <Group title="Travel, events and guides" open><div className="grid gap-1">{box(JOURNEYS, "Journeys")}{box(LINES, "Lines")}{box(EVENTS, "Events")}{box(GUIDES, "Guides")}</div></Group>
      {s.ships.length > 0 && <Group title="Ships" open>
        <Select aria-label="Which ships" value={picked} onValueChange={(v) => setView({ ships: filter(v) })} options={[{ value: "all", label: "Every ship" }, { value: "none", label: "No ships" }, ...roles.map((r) => ({ value: `role:${r}`, label: `Role: ${r}` })), ...owners.map(([id, t]) => ({ value: `owner:${id}`, label: `Of ${t}` })), { value: "some", label: "The ones I choose" }]} />
        {f.show === "some" && <div className="grid gap-1">{s.ships.map((x) => <Checkbox key={x.id} label={entryOf(x.id)?.title || "Untitled"} checked={f.ids.includes(x.id)} onCheckedChange={(on) => setView({ ships: { show: "some", ids: on === true ? [...f.ids, x.id] : f.ids.filter((i) => i !== x.id) } })} />)}</div>}
      </Group>}
      <Group title="Canon" open><Select aria-label="Which pages count" value={view.canon ?? "current"} onValueChange={(v) => setView({ canon: v as CanonFilter })} options={Object.entries(canonFilters).map(([value, label]) => ({ value, label }))} /></Group>
      {naming && <NameDialog title={naming === "new" ? "New layer" : "Rename layer"} action={naming === "new" ? "Add layer" : "Rename"} start={naming === "new" ? "" : naming.name} onClose={() => setNaming(null)} onSave={(name) => store.do({ op: "layer.put", id: naming === "new" ? crypto.randomUUID() : naming.id, name })} />}
      {style && <StyleDialog style={style === "new" ? null : style} onClose={() => setStyle(null)} />}
    </div>
  );
}

/** Saved ways of looking: what shows, what it's called, and from where. A chart drawn by one faction is one of these. */
export function Views() {
  const { s, store, scene, view, viewId, openView: open, setView } = useMap(), [naming, setNaming] = useState<"new" | "rename" | null>(null), now = s.views.find((v) => v.id === viewId);
  const own = s.objects.filter((o) => o.viewId === viewId && viewId).length;
  return (
    <div className="grid gap-4">
      <RadioGroup label="View" value={viewId ?? "open"} onValueChange={(v) => open(v === "open" ? null : v)} options={[{ value: "open", label: "The whole map" }, ...s.views.map((v) => ({ value: v.id, label: v.name }))]} />
      <Button data-edits size="sm" className="justify-self-start" onClick={() => setNaming("new")}><PlusIcon aria-hidden className="size-4" />Save what shows as a view</Button>
      {now ? (
        <div className="grid gap-4 border-t pt-4">
          <p className="text-ui-sm text-muted">Changes to layers, hidden things and names are kept with {now.name}.{own > 0 && ` ${own === 1 ? "1 thing shows" : `${own} things show`} only here.`} While you build, choose something to hide it, rename it or make it show only here.</p>
          <ColorInput label="Tint" none="None" value={view.tint} onChange={(tint) => setView({ tint })} />
          <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setView({ camera: scene?.getCamera() })}><CameraIcon aria-hidden className="size-4" />Open from here</Button><Button size="sm" look="quiet" onClick={() => setNaming("rename")}>Rename</Button><Button size="sm" look="quiet" onClick={() => { open(null); store.do({ op: "view.remove", id: now.id }); }}>Remove view</Button></div>
          {view.hidden.length > 0 && <Button size="sm" look="quiet" className="justify-self-start" onClick={() => setView({ hidden: [] })}>Show the {view.hidden.length} hidden here</Button>}
        </div>
      ) : <p className="text-ui-sm text-muted">A view remembers its layers, what’s hidden, other names for places and a tint. Use one for each chart your factions would draw.</p>}
      {naming && <NameDialog title={naming === "new" ? "New view" : "Rename view"} action={naming === "new" ? "Save view" : "Rename"} start={naming === "new" ? "" : now?.name ?? ""} onClose={() => setNaming(null)}
        onSave={(name) => { if (naming === "rename" && now) return store.do({ op: "view.put", id: now.id, name, data: now.data }); const id = crypto.randomUUID(); store.do({ op: "view.put", id, name, data: { ...openView, ...view, camera: scene?.getCamera() ?? null } }); open(id); }} />}
    </div>
  );
}

const guideKinds = { direction: "A direction", band: "A level band", shell: "A shell around everything" } as const;
/** Named directions and boundaries, so up and down mean something here. */
export function Guides() {
  const { s, store, scene } = useMap(), [open, setOpen] = useState<string | null>(null), list = s.settings.guides, put = (guides: Guide[]) => store.do({ op: "settings", guides }), change = (id: string, p: Partial<Guide>) => put(list.map((g) => (g.id === id ? { ...g, ...p } : g)));
  const add = () => { const id = crypto.randomUUID(); put([...list, { id, name: "New direction", kind: "direction", size: 40, at: [0, 0, 0], toward: [0, 1, 0], color: "pale" }]); setOpen(id); };
  return (
    <div className="grid gap-4">
      {!list.length && <p className="text-ui-sm text-muted">Name a direction, a level band or an outer edge, so the map always tells you which way you’re facing.</p>}
      {list.map((g) => (
        <details key={g.id} open={open === g.id} onToggle={(e) => { if (e.currentTarget.open) setOpen(g.id); else if (open === g.id) setOpen(null); }} className="border-b pb-2">
          <summary className="flex h-control cursor-pointer items-center text-ui-sm transition-colors hover:text-brass max-md:h-touch">{g.name}</summary>
          <div className="grid gap-4 pb-3">
            <Field label="Name">{(c) => <Input {...c} maxLength={120} value={g.name} onChange={(e) => { if (e.target.value.trim()) change(g.id, { name: e.target.value }); }} />}</Field>
            <Field label="Kind">{(c) => <Select {...c} value={g.kind} onValueChange={(v) => change(g.id, { kind: v as Guide["kind"], ...(v === "band" ? { toward: [60, 0, 0] as Vec, size: 6 } : v === "shell" ? { size: 80 } : { toward: [0, 1, 0] as Vec, size: 40 }) })} options={Object.entries(guideKinds).map(([value, label]) => ({ value, label }))} />}</Field>
            <NumberField label={g.kind === "band" ? "Height" : g.kind === "shell" ? "Radius" : "Length"} min={0} step={1} value={g.size} onChange={(size) => change(g.id, { size })} />
            <PlaceInput label={g.kind === "direction" ? "Starts at" : "Center"} value={g.at} onChange={(at) => change(g.id, { at })} />
            {g.kind === "direction" && <><PlaceInput label="Points toward" value={g.toward} onChange={(toward) => change(g.id, { toward })} /><Button size="sm" className="justify-self-start" onClick={() => { const c = scene?.getCamera(); if (c) change(g.id, { toward: c.to.map((n, i) => Math.round((n - c.from[i]) * 100) / 100) as Vec }); }}>Point it where I’m looking</Button></>}
            {g.kind === "band" && <NumberField label="How wide" min={10} step={5} value={Math.hypot(g.toward[0], g.toward[2])} onChange={(n) => change(g.id, { toward: [n, 0, 0] })} />}
            <ColorInput label="Color" value={g.color} onChange={(color) => { if (color) change(g.id, { color }); }} />
            <Button size="sm" look="quiet" className="justify-self-start" onClick={() => put(list.filter((x) => x.id !== g.id))}><TrashIcon aria-hidden className="size-4" />Remove</Button>
          </div>
        </details>
      ))}
      <Button data-edits size="sm" className="justify-self-start" onClick={add}><PlusIcon aria-hidden className="size-4" />New guide</Button>
    </div>
  );
}
