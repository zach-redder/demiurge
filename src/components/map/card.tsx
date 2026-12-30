"use client";

import { ArrowSquareOutIcon, CrosshairIcon, SquareSplitHorizontalIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { EntrySummary } from "@/components/ui/entry";
import { Skeleton } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { useShell, useWorld, type Brief } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { call, messageOf } from "@/lib/api";
import { formatTimes } from "@/lib/calendar";
import { useMap } from "./context";
import { StopsEditor, type NamedCall } from "./stops-editor";

type CardData = Brief & { fields: Record<string, unknown>; links: { id: string; relation: string; fieldId: string | null; entry: Brief }[] };
const LINKS = 12;

/** The chosen thing: what it is, its facts and what it's tied to. */
export function MapCard({ children }: { children?: ReactNode }) {
  const { chosen, choose, scene, entryOf, s, store } = useMap(), { lookOf, typeOf, calendar } = useWorld(), { openBeside } = useShell(), id = chosen!.entryId;
  const [state, setState] = useState<{ id: string; saves: unknown; card?: CardData; error?: string } | null>(null), entry = entryOf(id), saves = s.members;
  // Read again when links may have changed, keeping the old card up meanwhile.
  useEffect(() => {
    const stop = new AbortController();
    call<CardData>(`/api/entries/${id}?card`, { signal: stop.signal }).then((card) => setState({ id, saves, card })).catch((e) => { if (!stop.signal.aborted) setState({ id, saves, error: messageOf(e) }); });
    return () => stop.abort();
  }, [id, saves]);
  const card = state?.id === id ? state.card : undefined, known = card ?? entry, type = known && typeOf(known.typeId), journey = s.journeys.find((j) => j.id === id);
  const facts = card && type ? type.fields.flatMap((f): { label: string; value: ReactNode }[] => { if (f.secret) return []; const v = card.fields[f.id], linked = card.links.filter((l) => l.fieldId === f.id); return linked.length ? [{ label: f.label, value: <span className="grid gap-1">{linked.map((l) => <EntryLink key={l.id} entry={l.entry} />)}</span> }] : v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length) || typeof v === "object" && !Array.isArray(v) ? [] : [{ label: f.label, value: Array.isArray(v) ? v.join(", ") : v === true ? "Yes" : String(v) }]; }) : [];
  const others = card?.links.filter((l) => !l.fieldId) ?? [], when = entry && formatTimes(calendar, entry.times);
  const names = (placeId: string) => entryOf(placeId)?.title ?? card?.links.find((l) => l.entry.id === placeId)?.entry.title ?? "A place";
  return (
    <section aria-label={known?.title || "Chosen place"} className="grid gap-4">
      <h2 className="sr-only">Chosen on the map</h2>
      <div className="-mr-2 flex items-center">
        <Button size="sm" look="quiet" className="-ml-3" asChild><Link href={`/e/${id}`}><ArrowSquareOutIcon aria-hidden className="size-4" />Open the page</Link></Button>
        <span className="grow" />
        <IconButton label="Open beside the map" onClick={() => openBeside(id)}><SquareSplitHorizontalIcon /></IconButton><IconButton label="Fly there" onClick={() => scene?.flyTo(chosen!.id)}><CrosshairIcon /></IconButton><IconButton label="Close" onClick={() => choose(null)}><XIcon /></IconButton>
      </div>
      {known ? <>
        {known.imageId && <Picture id={known.imageId} alt="" className="max-h-menu w-full rounded-control object-cover" />}
        <EntrySummary title={known.title || "Untitled"} type={lookOf(known)} summary={known.summary} canon={known.canon as Brief["canon"]} />
        {when && <p className="text-ui-xs text-muted">{when}</p>}
      </> : state?.error ? <p className="text-ui-sm text-muted">{state.error}</p> : <Skeleton className="h-24" />}
      {children}
      {journey && <div className="border-t pt-4"><h3 className="mb-3 text-ui-sm font-medium">Stops</h3><StopsEditor calls={journey.calls.map((c) => ({ ...c, title: names(c.placeId) }))}
        onPut={(list) => { for (const { call: c } of list) if (!entryOf(c.placeId)) store.know({ id: c.placeId, title: c.title, typeId: "" }); store.do(...list.map(({ call: { title: _, note = "", ...c }, position }: { call: NamedCall; position: number }) => ({ op: "call.put" as const, journeyId: journey.id, position, note, ...c }))); }} onRemove={(x) => store.do({ op: "call.remove", id: x })} /></div>}
      {facts.length > 0 && <dl className="grid gap-2 border-t pt-4 text-ui-sm">{facts.map((f) => <div key={f.label} className="grid grid-cols-3 gap-3"><dt className="text-muted">{f.label}</dt><dd className="col-span-2 min-w-0">{f.value}</dd></div>)}</dl>}
      {others.length > 0 && <div className="border-t pt-4"><h3 className="mb-2 text-ui-sm font-medium">Connections</h3><ul className="grid gap-1 text-ui-sm">{others.slice(0, LINKS).map((l) => <li key={l.id} className="flex min-w-0 gap-2"><span className="shrink-0 text-muted">{l.relation}</span><EntryLink entry={l.entry} /></li>)}</ul>{others.length > LINKS && <p className="mt-2 text-ui-xs text-faint">{others.length - LINKS} more on the page</p>}</div>}
    </section>
  );
}
