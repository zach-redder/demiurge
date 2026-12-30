"use client";

import { FlagIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useState } from "react";
import { FlagDialog } from "@/components/entry/flags";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Field, Input, RadioGroup, Switch } from "@/components/ui/inputs";
import { cx } from "@/components/ui/cx";
import { Combobox, Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { PagePicker } from "@/components/world/page-picker";
import { formatDate } from "@/lib/calendar";
import { lookOf, type Look, type MapObject, type Orbit, type StateLook, type Vec } from "@/lib/map";
import { distance } from "@/lib/space";
import { flagSpot } from "@/server/actions/entries";
import { useMap } from "./context";
import { LookForm, PathSample, StyleDialog } from "./looks";
import { ColorInput, Group, NumberField, NumberInput, PlaceInput, Range } from "./parts";

const NONE = "none", tidy = (n: number) => Math.round(n * 100) / 100;
const freshOrbit = (radius: number): Orbit => ({ radius: tidy(radius), tilt: 0, speed: 0.5, phase: 0 });

function BodyParts({ o, save }: { o: MapObject; save: (patch: Partial<MapObject>) => void }) {
  const { s, scene, entryOf } = useMap(), here = () => scene?.positionOf(o.id) ?? o.at;
  // Nothing can hang on what hangs on it.
  const below = new Set([o.id]); for (let grew = true; grew;) { grew = false; for (const x of s.objects) if (x.parentId && below.has(x.parentId) && !below.has(x.id)) { below.add(x.id); grew = true; } }
  const parents = s.objects.filter((x) => x.shape === "body" && !below.has(x.id)).map((x) => ({ value: x.id, label: entryOf(x.entryId)?.title || "Untitled" }));
  const join = (parentId: string) => {
    if (parentId === NONE) return save({ parentId: null, orbit: null, at: here().map(tidy) as Vec });
    const up = scene?.positionOf(parentId) ?? [0, 0, 0], at = here(), far = distance(at, up);
    if (o.orbit) save({ parentId, orbit: { ...o.orbit, radius: o.orbit.radius || Math.max(1.5, tidy(far)) } }); else save({ parentId, at: at.map((n, i) => tidy(n - up[i])) as Vec });
  };
  const circle = (on: boolean) => { const up = (o.parentId && scene?.positionOf(o.parentId)) || o.at, far = distance(here(), up); if (on) save({ orbit: freshOrbit(far > 0.2 && far < 40 ? far : 3), ...(o.parentId ? { at: [0, 0, 0] as Vec } : {}) }); else save({ orbit: null, at: (o.parentId ? here().map((n, i) => tidy(n - up[i])) : here().map(tidy)) as Vec }); };
  return (
    <Group title="Where it is" open>
      <Field label="Moves with">{(c) => <Combobox {...c} label="Moves with" placeholder="Nothing" empty="No other place has that name." value={o.parentId ?? NONE} onChange={join} options={[{ value: NONE, label: "Nothing" }, ...parents]} />}</Field>
      <Switch label={o.parentId ? "Goes round it" : "Goes round this spot"} checked={Boolean(o.orbit)} onCheckedChange={circle} />
      {o.orbit ? <>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Distance" min={0} max={1000} step={0.5} value={o.orbit.radius} onChange={(radius) => save({ orbit: { ...o.orbit!, radius } })} /><NumberField label="Tilt" min={-180} max={180} step={5} value={o.orbit.tilt} onChange={(tilt) => save({ orbit: { ...o.orbit!, tilt } })} />
          <NumberField label="Turns a minute" min={-60} max={60} value={o.orbit.speed} onChange={(speed) => save({ orbit: { ...o.orbit!, speed } })} /><NumberField label="Starts at" min={0} max={1} step={0.05} value={o.orbit.phase} onChange={(phase) => save({ orbit: { ...o.orbit!, phase } })} />
        </div>
        <Range label="Stretched" min={0} max={0.95} value={o.orbit.stretch ?? 0} onChange={(stretch) => save({ orbit: { ...o.orbit!, stretch: Math.min(0.95, stretch) } })} />
        {!o.parentId && <PlaceInput label="Center" value={o.at} onChange={(at) => save({ at })} />}
      </> : <PlaceInput label={o.parentId ? "From it" : "Position"} value={o.at} onChange={(at) => save({ at })} />}
    </Group>
  );
}

function PathParts({ o, save }: { o: MapObject; save: (patch: Partial<MapObject>) => void }) {
  const { s, setTool, objectOf, entryOf } = useMap(), [style, setStyle] = useState<"new" | "edit" | null>(null), now = s.styles.find((x) => x.id === o.styleId);
  return (
    <>
      <Group title="Style" open>
        <div className="flex items-center gap-2"><div className="min-w-0 grow"><Select aria-label="Path style" value={now?.id ?? NONE} onValueChange={(v) => save({ styleId: v === NONE ? null : v })} options={[{ value: NONE, label: "Plain" }, ...s.styles.map((x) => ({ value: x.id, label: x.name, look: <span className="flex items-center gap-2"><PathSample look={x} />{x.name}</span> }))]} /></div>
          {now && <IconButton label={`Edit the style ${now.name}`} onClick={() => setStyle("edit")}><PencilSimpleIcon /></IconButton>}<IconButton label="New path style" onClick={() => setStyle("new")}><PlusIcon /></IconButton></div>
        <ColorInput label="Color" none="As the style" value={o.look.color ?? null} onChange={(color) => { const { color: _, ...look } = o.look; save({ look: color ? { ...look, color } : look }); }} />
      </Group>
      <Group title={`Points (${o.points.length})`} open>
        {o.points.some((p) => !p.on) && <div aria-hidden className="flex gap-2 text-ui-xs text-muted"><div className="grid grow grid-cols-3 gap-2">{["Across", "Up", "Toward"].map((n) => <span key={n}>{n}</span>)}</div><span className="w-8 max-md:w-touch" /></div>}
        <ol className="grid gap-3">{o.points.map((p, i) => { const on = p.on ? objectOf(p.on) : undefined, set = (x: Partial<typeof p>) => save({ points: o.points.map((q) => (q.id === p.id ? { ...q, ...x } : q)) }); return (
          <li key={p.id} className={cx("flex gap-2", on ? "items-center" : "items-end")}>
            {on ? <p className="min-w-0 grow truncate text-ui-sm">{i + 1}. {entryOf(on.entryId)?.title}</p> : <div className="grid grow grid-cols-3 gap-2">{["across", "up", "toward"].map((name, k) => <NumberInput key={name} label={`Point ${i + 1}: ${name}`} step={0.5} value={p.at[k]} onChange={(n) => set({ at: p.at.map((x, j) => (j === k ? n : x)) as Vec })} />)}</div>}
            <IconButton label={`Remove point ${i + 1}`} className="size-8 max-md:size-touch" disabled={o.points.length <= 2} onClick={() => save({ points: o.points.filter((q) => q.id !== p.id) })}><TrashIcon /></IconButton>
          </li>
        ); })}</ol>
        <Button data-edits size="sm" className="justify-self-start" onClick={() => setTool({ kind: "draw", entryId: o.entryId, objectId: o.id, points: o.points })}><PlusIcon aria-hidden className="size-4" />Draw further</Button>
      </Group>
      {style && <StyleDialog style={style === "edit" ? now ?? null : null} onClose={() => setStyle(null)} onMade={(id) => save({ styleId: id })} />}
    </>
  );
}

function RegionParts({ o, look, save }: { o: MapObject; look: Look; save: (patch: Partial<MapObject>) => void }) {
  const { s, store, entryOf, setTool } = useMap(), [adding, setAdding] = useState(false), r = o.region!, set = (p: Partial<typeof r>) => save({ region: { ...r, ...p } }), members = s.members[o.entryId] ?? [];
  return (
    <>
      <Group title="Shape" open>
        <p aria-hidden className="-mb-3 text-ui-sm font-medium">Drawn as</p>
        <RadioGroup label="Drawn as" value={r.draw} onValueChange={(v) => set({ draw: v as typeof r.draw })} options={[{ value: "cloud", label: "A soft cloud" }, { value: "hull", label: "A glowing shell" }]} />
        <p aria-hidden className="-mb-3 text-ui-sm font-medium">Shaped by</p>
        <RadioGroup label="Shaped by" value={r.from} onValueChange={(v) => set({ from: v as typeof r.from })} options={[{ value: "members", label: "The places inside it" }, { value: "shape", label: "What I sculpt" }]} />
        {r.from === "members" ? <Range label="Reach around each place" min={0.5} max={30} step={0.5} value={r.reach} onChange={(reach) => set({ reach: Math.min(500, Math.max(0.1, reach)) })} /> : <>
          <div aria-hidden className="flex gap-2 text-ui-xs text-muted"><div className="grid grow grid-cols-4 gap-2">{["Across", "Up", "Toward", "Size"].map((n) => <span key={n}>{n}</span>)}</div><span className="w-8 max-md:w-touch" /></div>
          <ol className="grid gap-3">{r.blobs.map((b, i) => { const change = (x: Partial<typeof b>) => set({ blobs: r.blobs.map((q) => (q.id === b.id ? { ...q, ...x } : q)) }); return (
            <li key={b.id} className="flex items-end gap-2"><div className="grid grow grid-cols-4 gap-2">{["across", "up", "toward"].map((name, k) => <NumberInput key={name} label={`Ball ${i + 1}: ${name}`} step={0.5} value={b.at[k]} onChange={(n) => change({ at: b.at.map((x, j) => (j === k ? n : x)) as Vec })} />)}<NumberInput label={`Ball ${i + 1}: size`} min={0.1} max={500} step={0.5} value={b.r} onChange={(n) => change({ r: n })} /></div>
              <IconButton label={`Remove ball ${i + 1}`} className="size-8 max-md:size-touch" disabled={r.blobs.length < 2} onClick={() => set({ blobs: r.blobs.filter((q) => q.id !== b.id) })}><TrashIcon /></IconButton></li>
          ); })}</ol>
          <Button data-edits size="sm" className="justify-self-start" onClick={() => setTool({ kind: "ball", objectId: o.id })}><PlusIcon aria-hidden className="size-4" />Add a ball</Button>
        </>}
        <ColorInput label="Color" value={look.color} onChange={(color) => { if (color) save({ look: { ...o.look, color } }); }} />
        <Range label="Glow" min={0} max={3} value={look.glow} onChange={(glow) => save({ look: { ...o.look, glow: Math.min(3, glow) } })} />
      </Group>
      <Group title={`Inside it (${members.length})`} open={r.from === "members"}>
        {members.length ? <ul className="grid gap-1 text-ui-sm">{members.map((m) => <li key={m.id} className="flex min-h-8 items-center gap-2"><span className="min-w-0 grow truncate">{entryOf(m.id)?.title || "Untitled"}</span>{m.direct ? <IconButton label={`Take ${entryOf(m.id)?.title} out`} className="size-8 max-md:size-touch" onClick={() => store.do({ op: "member", regionId: o.entryId, entryId: m.id, on: false })}><TrashIcon /></IconButton> : <span className="text-ui-xs text-faint">through another place</span>}</li>)}</ul> : <p className="text-ui-sm text-muted">Whatever is located in this region counts as inside it.</p>}
        <Button data-edits size="sm" className="justify-self-start" onClick={() => setAdding(true)}><PlusIcon aria-hidden className="size-4" />Add a place</Button>
        <PagePicker open={adding} onOpenChange={setAdding} title="Place to add" exclude={[o.entryId, ...members.filter((m) => m.direct).map((m) => m.id)]} onPick={(p) => store.do({ op: "member", regionId: o.entryId, entryId: p.id, on: true })} />
      </Group>
    </>
  );
}

function Changes({ o, base, save }: { o: MapObject; base: Look; save: (patch: Partial<MapObject>) => void }) {
  const { entryOf, calendar, scene } = useMap(), changes = entryOf(o.entryId)?.times.states ?? [], [open, setOpen] = useState<string>(changes[0]?.id ?? "");
  if (!changes.length) return <Group title="Over time"><p className="text-ui-sm text-muted">When it exists, and what changes, is set on <Link href={`/e/${o.entryId}`} className="text-brass underline underline-offset-4">its page</Link>. Each change can then look different here.</p></Group>;
  const now = changes.find((c) => c.id === open) ?? changes[0], look: StateLook = o.states[now.id] ?? {}, set = (p: Partial<StateLook>) => { const next = { ...look, ...p }; for (const k of Object.keys(next) as (keyof StateLook)[]) if (next[k] === undefined) delete next[k]; save({ states: { ...o.states, [now.id]: next } }); };
  return (
    <Group title="Over time">
      <Select aria-label="Change" value={now.id} onValueChange={setOpen} options={changes.map((c) => ({ value: c.id, label: `${c.label} (${formatDate(calendar, c.at)})` }))} />
      <p className="text-ui-xs text-muted">From this change on:</p>
      <Checkbox label="It is gone from the map" checked={Boolean(look.hidden)} onCheckedChange={(on) => set({ hidden: on === true ? true : undefined })} />
      {!look.hidden && <>
        <Field label="It is called">{(c) => <Input {...c} maxLength={200} placeholder="The same" value={look.label ?? ""} onChange={(e) => set({ label: e.target.value || undefined })} />}</Field>
        {o.shape === "body" && !o.orbit && <><Checkbox label="It sits somewhere else" checked={Boolean(look.at)} onCheckedChange={(on) => set({ at: on === true ? (o.parentId ? o.at : ((scene?.positionOf(o.id) ?? o.at).map(tidy) as Vec)) : undefined })} />{look.at && <PlaceInput label="Its place then" value={look.at} onChange={(at) => set({ at })} />}</>}
        <Checkbox label="It looks different" checked={Boolean(look.look)} onCheckedChange={(on) => set({ look: on === true ? { color: base.color } : undefined })} />
        {look.look && (o.shape === "body" ? <LookForm small value={{ ...base, ...look.look }} onChange={(p) => set({ look: { ...look.look, ...p } })} /> : <ColorInput label="Color" value={look.look.color ?? base.color} onChange={(color) => { if (color) set({ look: { ...look.look, color } }); }} />)}
      </>}
    </Group>
  );
}

/** Everything about how the chosen object is placed. Each change saves by itself. */
export function Inspector({ o }: { o: MapObject }) {
  const { store, s, kinds, entryOf, choose, view, viewId, setView, look } = useMap(), { typeOf } = useWorld(), toast = useToast(), [asking, setAsking] = useState<"flag" | "swap" | null>(null);
  const entry = entryOf(o.entryId), type = entry && kinds.get(entry.typeId), typeLook = type?.mapLook ?? (type ? { color: type.accent } : null), base = lookOf(typeLook, { ...(entry?.accent ? { color: entry.accent } : {}), ...o.look }), typeName = look(o.entryId).name;
  const save = (patch: Partial<MapObject>) => store.do({ op: "object.save", id: o.id, patch: patch as never }), activeView = s.views.find((v) => v.id === viewId);
  const remove = () => { store.do({ op: "object.remove", ids: [o.id] }); choose(null); toast({ title: `${entry?.title || "It"} is off the map`, description: "Its page is untouched.", action: { label: "Undo", onClick: () => store.do({ op: "object.restore", ids: [o.id] }) } }); };
  return (
    <div className="grid">
      {o.shape === "body" && <Group title="Look" open>
        <LookForm value={base} onChange={(p) => save({ look: { ...o.look, ...p } })} />
        {Object.keys(o.look).length > 0 && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => store.do({ op: "type.look", typeId: entry!.typeId, look: (({ image: _, ...rest }) => rest)(base) }, { op: "object.save", id: o.id, patch: { look: {} } })}>Use for every {typeName.toLowerCase()}</Button><Button size="sm" look="quiet" onClick={() => save({ look: {} })}>Back to the usual</Button></div>}
      </Group>}
      {o.shape === "body" && <BodyParts o={o} save={save} />}
      {o.shape === "path" && <PathParts o={o} save={save} />}
      {o.shape === "region" && o.region && <RegionParts o={o} look={lookOf(typeLook, { color: entry?.accent ?? type?.accent ?? "violet", ...o.look })} save={save} />}
      <Changes key={o.id} o={o} base={base} save={save} />
      <Group title="Layers and views">
        {s.layers.map((l) => <Checkbox key={l.id} label={l.name} checked={o.layers.includes(l.id)} onCheckedChange={(on) => save({ layers: on === true ? [...o.layers, l.id] : o.layers.filter((x) => x !== l.id) })} />)}
        {!s.layers.length && <p className="text-ui-sm text-muted">Make a layer of your own under Layers to group things across types.</p>}
        {activeView && <>
          <Checkbox label={`Only on ${activeView.name}`} checked={o.viewId === viewId} onCheckedChange={(on) => save({ viewId: on === true ? viewId : null })} />
          <Checkbox label={`Hidden on ${activeView.name}`} checked={view.hidden.includes(o.id)} onCheckedChange={(on) => setView({ hidden: on === true ? [...view.hidden, o.id] : view.hidden.filter((x) => x !== o.id) })} />
          <Field label={`Its name on ${activeView.name}`}>{(c) => <Input {...c} maxLength={200} placeholder={entry?.title} value={view.labels[o.id] ?? ""} onChange={(e) => { const { [o.id]: _, ...labels } = view.labels; setView({ labels: e.target.value ? { ...labels, [o.id]: e.target.value } : labels }); }} />}</Field>
        </>}
      </Group>
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button size="sm" onClick={() => setAsking("flag")}><FlagIcon aria-hidden className="size-4" />Flag</Button>
        <Button size="sm" onClick={() => setAsking("swap")}>Give this place to another page</Button>
        <Button size="sm" look="danger" onClick={remove}><TrashIcon aria-hidden className="size-4" />Take off the map</Button>
      </div>
      {asking === "flag" && <FlagDialog about={`${entry?.title || "Untitled"} on the map`} onClose={() => setAsking(null)} onSave={async (kind, note) => { await flagSpot({ entryId: o.entryId, kind, note, place: "map" }); await store.reload(); }} />}
      <PagePicker open={asking === "swap"} onOpenChange={(on) => setAsking(on ? "swap" : null)} title="Page that takes this place" exclude={[o.entryId]} createAs={entry && typeOf(entry.typeId) ? [entry.typeId] : undefined} onPick={(p) => { store.know({ ...p, typeId: entry?.typeId ?? "" }); save({ entryId: p.id }); choose({ id: o.id, entryId: p.id }); }} />
    </div>
  );
}
