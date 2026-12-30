"use client";

import { CaretLeftIcon, CaretRightIcon, PlusIcon, PresentationIcon } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { accents } from "@/components/ui/cx";
import { Checkbox, Field, Input, RadioGroup } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { WhenInput } from "@/components/world/date-input";
import { MultiPick } from "@/components/world/filter-bar";
import { MediaPicker } from "@/components/world/media-picker";
import { call, messageOf } from "@/lib/api";
import { formatWhen, precisionOf, whenAt, type When } from "@/lib/release";
import { byPhase, byYear, matches, noFilters, type Panel, type SlateFilters } from "@/lib/slate";
import { createPiece } from "@/server/actions/stories";
import type { StoryData } from "@/server/world/stories";
import { Presentation } from "./presentation";
import { CardFace, SlateCard, type Grab, type SlatePiece } from "./slate-card";
import { SlateOverview, type Change } from "./slate-overview";
import { SlatePanel } from "./slate-panel";
import { layPanel, useSize } from "./use-size";

type Zoom = "saga" | "phase" | "year";
const NONE = "none";

function AddPiece({ data, phaseId, onClose }: { data: StoryData; phaseId: string | null; onClose: () => void }) {
  const [title, setTitle] = useState(""), [release, setRelease] = useState<When | null>(null), [phase, setPhase] = useState(phaseId ?? NONE), [medium, setMedium] = useState(NONE), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await createPiece({ title: title.trim(), release, phaseId: phase === NONE ? null : phase, medium: medium === NONE ? null : medium }); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="New piece">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Title" error={error || undefined}>{(c) => <Input {...c} autoFocus maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Medium">{(c) => <Select {...c} value={medium} onValueChange={setMedium} options={[{ value: NONE, label: "Not chosen yet" }, ...data.mediums.map((m) => ({ value: m, label: m }))]} />}</Field>
        <div><p className="mb-2 text-ui-sm font-medium">Release</p><WhenInput label="Release" value={release} onChange={setRelease} /></div>
        {data.phases.length > 0 && <Field label="Phase">{(c) => <Select {...c} value={phase} onValueChange={setPhase} options={[{ value: NONE, label: "None" }, ...data.phases.map((p) => ({ value: p.id, label: p.title || "Untitled" }))]} />}</Field>}
        <Button type="submit" look="primary" loading={busy} disabled={!title.trim()} className="justify-self-end">Add piece</Button>
      </form>
    </Dialog>
  );
}

/** Edits show at once. Each stays on top until the server's copy of the piece has caught up with it. */
function useEdits(data: StoryData) {
  const router = useRouter(), toast = useToast(), [edits, setEdits] = useState<Record<string, { change: Change; /** Null while saving */ version: number | null }>>({});
  const queue = useRef(new Map<string, { last: Promise<unknown>; version: number; waiting: number }>());
  const save = (id: string, change: Change) => {
    setEdits((e) => ({ ...e, [id]: { change: { ...(e[id] && (e[id].version === null || data.pieces.find((p) => p.id === id)!.version < e[id].version!) ? e[id].change : {}), ...change }, version: null } }));
    const q = queue.current.get(id) ?? { last: Promise.resolve(), version: 0, waiting: 0 };
    q.version = Math.max(q.version, data.pieces.find((p) => p.id === id)!.version); q.waiting++;
    const f = data.fieldIds, fields: Record<string, unknown> = {};
    if ("release" in change) fields[f.release] = change.release;
    if ("stage" in change) fields[f.status] = change.stage || null;
    if ("headliner" in change) fields[f.headliner] = change.headliner;
    const patch = { ...(Object.keys(fields).length ? { fields } : {}), ...("imageId" in change ? { imageId: change.imageId } : {}) };
    const send = async () => {
      try {
        const r = await call<{ version: number }>(`/api/entries/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: q.version, patch, ...("phaseId" in change ? { links: { [f.phase]: change.phaseId ? [change.phaseId] : [] } } : {}) }) });
        q.version = r.version; q.waiting--;
        if (!q.waiting) setEdits((e) => ({ ...e, [id]: { ...e[id], version: r.version } }));
        router.refresh();
        return true;
      } catch (e) {
        q.waiting--;
        setEdits((all) => { const rest = { ...all }; delete rest[id]; return rest; });
        toast({ title: "That change wasn’t saved", description: messageOf(e), error: true });
        queue.current.delete(id); router.refresh();
        return false;
      }
    };
    const done = q.last.then(send);
    q.last = done; queue.current.set(id, q);
    return done;
  };
  const pieces = useMemo(() => data.pieces.map((p) => { const e = edits[p.id]; return e && (e.version === null || p.version < e.version) ? { ...p, ...e.change } : p; }), [data.pieces, edits]);
  return { pieces, save };
}

/** The release slate: every piece, standing where it comes out. */
export function Slate({ data }: { data: StoryData }) {
  const { lookOf, key } = useWorld(), router = useRouter(), toast = useToast(), [ref, size] = useSize(), edited = useEdits(data);
  const [filters, setFilters] = useState<SlateFilters>(noFilters), [zoom, setZoom] = useState<Zoom>("saga"), [at, setAt] = useState(0), [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState<{ phaseId: string | null } | null>(null), [picture, setPicture] = useState<string | null>(null), [showing, setShowing] = useState(false), [grab, setGrab] = useState<(Grab & { when: When | null; panel: string | null }) | null>(null);
  const set = (patch: Partial<SlateFilters>) => setFilters((f) => ({ ...f, ...patch })), filtering = JSON.stringify(filters) !== JSON.stringify(noFilters);
  const people = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);
  const all = useMemo(() => { const series = new Map(data.series.map((s) => [s.id, s])); return edited.pieces.map((p): SlatePiece => { const s = p.seriesIds.flatMap((id) => series.get(id) ?? [])[0]; return { ...p, look: p.style ?? s?.style ?? null, kicker: s?.title ?? "" }; }); }, [edited.pieces, data.series]);
  const phases = useMemo(() => data.phases.filter((p) => p.canon !== "Retired").map((p, i) => ({ ...p, accent: p.accent ?? accents[i % 5] })), [data.phases]);
  const shown = useMemo(() => all.filter((p) => matches(p, filters)), [all, filters]), undated = shown.filter((p) => !p.release);
  const panels = useMemo(() => (zoom === "year" ? byYear(shown, phases) : byPhase(shown, phases, !filtering)), [zoom, shown, phases, filtering]);
  const index = Math.min(at, Math.max(0, panels.length - 1)), visible = zoom === "saga" ? panels : panels.slice(index, index + 1);
  const lines = useMemo(() => new Map(size && !size.upright ? panels.map((p) => [p.id, layPanel(p, size)]) : []), [panels, size]);
  const meetings = data.convergences.filter((c) => c.canon !== "Retired").map((c) => ({ ...c, look: lookOf(c).accent }));
  const used = (pick: (p: SlatePiece) => string[]) => { const ids = new Set(all.flatMap(pick)); return data.people.filter((p) => ids.has(p.id)).map((p) => ({ value: p.id, label: p.title })).sort((a, b) => a.label.localeCompare(b.label)); };

  /** The panel under a card in the hand, and the date it would get there. */
  const placeAt = (g: Grab) => {
    const el = document.elementsFromPoint(g.pointer.x, g.pointer.y).map((x) => x.closest<HTMLElement>("[data-panel]")).find(Boolean), line = el && lines.get(el.dataset.panel!), track = el?.querySelector("[data-line]");
    if (!el || !line || !track) return { when: null, panel: null };
    const p = all.find((x) => x.id === g.id)!;
    return { when: whenAt(line.timeAt(g.x - track.getBoundingClientRect().left), p.release ? precisionOf(p.release) : "season"), panel: el.dataset.panel! };
  };
  const onGrab = (g: Grab | null) => {
    if (!g) return setGrab(null);
    const edge = 72; // Close to the top or bottom, the page follows the card.
    if (g.pointer.y < edge) window.scrollBy(0, -24); else if (g.pointer.y > innerHeight - edge) window.scrollBy(0, 24);
    setGrab({ ...g, ...placeAt(g) });
  };
  const onDrop = (g: Grab) => {
    const { when, panel } = placeAt(g), p = all.find((x) => x.id === g.id)!;
    if (!when || !panel) return;
    const phaseId = zoom === "year" ? p.phaseId : panels.find((x) => x.id === panel)!.phaseId, change: Change = { ...(when !== p.release ? { release: when } : {}), ...(phaseId !== p.phaseId ? { phaseId } : {}) };
    if (!Object.keys(change).length) return;
    const back: Change = { ...("release" in change ? { release: p.release } : {}), ...("phaseId" in change ? { phaseId: p.phaseId } : {}) };
    void edited.save(p.id, change).then((ok) => { if (ok) toast({ title: `${p.title} moved to ${formatWhen(when)}`, description: "phaseId" in change ? (phaseId ? `Now in ${phases.find((x) => x.id === phaseId)?.title}` : "Now outside the phases") : undefined, action: { label: "Undo", onClick: () => void edited.save(p.id, back) } }); });
  };
  const card = (p: SlatePiece, left?: boolean) => (
    <SlateCard piece={p} left={left} open={open === p.id} onOpen={setOpen} onVisit={(id) => router.push(`/e/${id}`)} faded={grab?.id === p.id} {...(size?.upright ? {} : { onGrab, onDrop })}>
      <SlateOverview piece={p} data={data} people={people} onChange={(c) => void edited.save(p.id, c)} onPicture={() => { setOpen(null); setPicture(p.id); }} />
    </SlateCard>
  );
  const held = grab && all.find((p) => p.id === grab.id);
  const options = (list: string[]) => list.map((x) => ({ value: x, label: x }));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-4 md:px-12">
        <MultiPick label="Medium" options={options([...new Set(all.map((p) => p.medium).filter(Boolean))])} values={filters.medium} onChange={(medium) => set({ medium })} />
        <MultiPick label="Series" options={data.series.map((s) => ({ value: s.id, label: s.title }))} values={filters.series} onChange={(series) => set({ series })} />
        <MultiPick label="Character" options={used((p) => p.cast)} values={filters.character} onChange={(character) => set({ character })} />
        <MultiPick label="Place" options={used((p) => p.settings)} values={filters.place} onChange={(place) => set({ place })} />
        <MultiPick label="Stage" options={options([...new Set([...data.stages, ...all.map((p) => p.stage).filter(Boolean)])])} values={filters.stage} onChange={(stage) => set({ stage })} />
        <Checkbox label="Headliners only" checked={filters.headliners} onCheckedChange={(on) => set({ headliners: on === true })} />
        {all.some((p) => p.canon === "Retired") && <Checkbox label="Show retired" checked={filters.retired} onCheckedChange={(on) => set({ retired: on === true })} />}
        {filtering && <Button size="sm" look="quiet" onClick={() => setFilters(noFilters)}>Clear</Button>}
        <div className="ml-auto flex flex-wrap items-center gap-3 max-md:ml-0">
          <RadioGroup label="Zoom" value={zoom} onValueChange={(v) => { setZoom(v as Zoom); setAt(0); }} options={[{ value: "saga", label: "Saga" }, { value: "phase", label: "Phase" }, { value: "year", label: "Year" }]} className="flex gap-4" />
          <Button size="sm" disabled={!panels.some((p) => p.pieces.length)} onClick={() => { setOpen(null); setShowing(true); }}><PresentationIcon aria-hidden className="size-4" />Present</Button>
          <Button data-edits size="sm" look="primary" onClick={() => setAdding({ phaseId: null })}><PlusIcon aria-hidden className="size-4" />New piece</Button>
        </div>
      </div>
      {zoom !== "saga" && panels.length > 1 && <div className="flex items-center justify-center gap-2 pb-2 text-ui-sm"><IconButton label={`Previous ${zoom}`} disabled={!index} onClick={() => setAt(index - 1)}><CaretLeftIcon /></IconButton><span className="min-w-menu text-center" aria-live="polite">{panels[index].title}</span><IconButton label={`Next ${zoom}`} disabled={index === panels.length - 1} onClick={() => setAt(index + 1)}><CaretRightIcon /></IconButton></div>}
      {undated.length > 0 && <section aria-label="Without a date" className="border-t px-4 py-3 md:px-12"><h2 className="text-ui-sm text-muted">Without a date{size && !size.upright && panels.length > 0 ? ". Drag one onto the line, or click it to choose a date." : ""}</h2><ul className="mt-2 flex gap-4 overflow-x-auto pb-2">{undated.map((p) => <li key={p.id} data-piece={p.id} className="w-titlecard shrink-0 rounded-card border bg-panel shadow-lit">{card(p)}</li>)}</ul></section>}
      <div ref={ref} className="border-t">
        {size ? visible.map((p: Panel<SlatePiece>) => <SlatePanel key={p.id} panel={p} sizes={size} line={lines.get(p.id) ?? null} meetings={meetings} card={card} target={grab?.panel === p.id} onAdd={zoom === "year" ? undefined : () => setAdding({ phaseId: p.phaseId })} />) : <div className="h-slate-low" />}
      </div>
      {!panels.length && <div className="grid justify-items-start gap-4 px-4 py-12 md:px-12"><p className="max-w-measure font-reading text-prose text-muted">{filtering ? "No dated piece matches these filters." : "Every story you plan stands here on the day it comes out. Add a piece with a release date, or a phase to group a few."}</p>{filtering ? <Button onClick={() => setFilters(noFilters)}>Clear the filters</Button> : key("phase") && <Button onClick={() => setAdding({ phaseId: null })}>Add your first piece</Button>}</div>}
      {held && <div aria-hidden className="pointer-events-none fixed z-60 w-titlecard -translate-x-1/2 -translate-y-1/2" style={{ left: grab.x, top: grab.y }}><CardFace still piece={held} /><p className="mt-2 rounded-control border border-brass bg-overlay px-2 text-center text-ui-xs">{grab.when ? formatWhen(grab.when) : "Drop it on a line"}</p></div>}
      {adding && <AddPiece data={data} phaseId={adding.phaseId} onClose={() => setAdding(null)} />}
      <MediaPicker open={picture !== null} onOpenChange={(o) => { if (!o) setPicture(null); }} kind="image" onPick={([id]) => { if (picture && id) void edited.save(picture, { imageId: id }); }} />
      {showing && <Presentation panels={panels.filter((p) => p.pieces.length)} meetings={meetings} start={zoom === "saga" ? 0 : index} onClose={() => setShowing(false)} />}
    </div>
  );
}
