"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChartPicture } from "@/components/chart/art";
import { usePinLooks } from "@/components/chart/viewer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { call, messageOf } from "@/lib/api";
import { createPage } from "@/server/actions/entries";
import type { ChartData } from "@/server/world/chart";
import type { Found, PlaceView } from "@/server/world/places";

const FEW = 8;
/** What belongs beside a place's facts: other places in it, and the peoples who live there. */
const beside = (g: PlaceView["groups"][number]) => g.section === "worlds" || g.key === "species" || g.key === "culture";

function Things({ name, items, headings: H }: { name: string; items: Found[]; headings: "h2" | "h3" }) {
  const [all, setAll] = useState(false), shown = all ? items : items.slice(0, FEW);
  return (
    <section>
      <H className="mb-2 flex items-baseline gap-2 text-ui-sm font-medium text-muted">{name}<span className="text-ui-xs tabular-nums text-faint">{items.length}</span></H>
      <ul className="grid gap-2 text-ui-sm">{shown.map(({ entry, through }) => <li key={entry.id} className="min-w-0"><EntryLink entry={entry} />{through && <span className="ml-2 text-ui-xs text-faint">{through.title}</span>}</li>)}</ul>
      {items.length > FEW && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2 text-ui-xs text-muted underline underline-offset-4 transition-colors hover:text-text max-md:min-h-touch">{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </section>
  );
}

/** Its moons, cities, gates and lanes, next to the facts. */
export function PlaceCard({ place }: { place: PlaceView }) {
  const groups = place.groups.filter(beside);
  if (!groups.length && !place.lanes.length) return null;
  return (
    <section aria-label="In and around it" className="grid gap-4 rounded-card border bg-panel px-4 py-3 shadow-lit">
      {groups.map((g) => <Things key={g.key ?? g.name} name={g.name} items={g.items} headings="h2" />)}
      {place.lanes.length > 0 && <section><h2 className="mb-2 text-ui-sm font-medium text-muted">Lanes</h2><ul className="grid gap-2 text-ui-sm">{place.lanes.map((l) => <li key={l.entry.id}><EntryLink entry={l.entry} />{l.to.length > 0 && <span className="ml-2 text-ui-xs text-faint">to {l.to.map((t) => t.title).join(", ")}</span>}</li>)}</ul></section>}
    </section>
  );
}

/** People, events, pieces and everything else tied to a place, without anyone keeping a list. */
export function Gathered({ place }: { place: PlaceView }) {
  const groups = place.groups.filter((g) => !beside(g));
  if (!groups.length) return null;
  return <section aria-labelledby="gathered"><h2 id="gathered" className="mb-4 font-display text-section font-semibold">From here</h2><div className="grid gap-8 @palette:grid-cols-2 @page:grid-cols-3">{groups.map((g) => <Things key={g.key ?? g.name} name={g.name} items={g.items} headings="h3" />)}</div></section>;
}

function Thumbnail({ entry, through }: Found) {
  const [data, setData] = useState<ChartData | null>(null), [box, setBox] = useState<HTMLElement | null>(null), pins = usePinLooks(useMemo(() => data?.pages ?? [], [data]));
  // Drawings can be large, so each is read only once it's about to be seen.
  useEffect(() => {
    if (!box) return;
    const stop = new AbortController(), eye = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; eye.disconnect(); call<ChartData>(`/api/chart/${entry.id}`, { signal: stop.signal }).then(setData, () => {}); }, { rootMargin: "50%" });
    eye.observe(box); return () => { eye.disconnect(); stop.abort(); };
  }, [box, entry.id]);
  return (
    <li ref={setBox}>
      <Link href={`/e/${entry.id}`} className="group block overflow-hidden rounded-card border bg-panel shadow-lit transition-colors hover:border-brass">
        <span className="grid aspect-video place-items-center overflow-hidden bg-canvas">{data ? data.drawing ? <ChartPicture d={data.drawing} pins={pins} label="" className="size-full" /> : <span className="text-ui-sm text-faint">Nothing drawn yet</span> : <Skeleton className="size-full" />}</span>
        <span className="block border-t px-4 py-2 text-ui-sm"><span className="font-medium transition-colors group-hover:text-brass">{entry.title || "Untitled"}</span>{through && <span className="ml-2 text-ui-xs text-faint">{through.title}</span>}</span>
      </Link>
    </li>
  );
}
/** The hand-made maps of a place and of what's in it. */
export function PlaceMaps({ id, title, maps }: { id: string; title: string; maps: Found[] }) {
  const router = useRouter(), toast = useToast(), { key } = useWorld(), [busy, setBusy] = useState(false), type = key("chart"), shows = type?.fields.find((f) => f.key === "shows");
  const start = async () => {
    if (!type) return;
    setBusy(true);
    try {
      const made = await createPage({ typeId: type.id, title: `Map of ${title || "somewhere"}` });
      if (shows) await call(`/api/entries/${made.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: 1, links: { [shows.id]: [id] } }) });
      router.push(`/e/${made.id}/draw`);
    } catch (e) { toast({ title: "The map wasn’t made", description: messageOf(e), error: true }); setBusy(false); }
  };
  if (!type && !maps.length) return null;
  return (
    <section aria-labelledby="maps">
      <div className="mb-4 flex items-center justify-between gap-3"><h2 id="maps" className="font-display text-section font-semibold">Maps</h2>{type && <Button data-edits size="sm" loading={busy} onClick={() => void start()}><PlusIcon aria-hidden className="size-4" />Draw a map</Button>}</div>
      {maps.length ? <ul className="grid grid-cols-1 gap-4 @palette:grid-cols-2 @page:grid-cols-3">{maps.map((m) => <Thumbnail key={m.entry.id} {...m} />)}</ul> : <p className="text-ui-sm text-muted">Coastlines, city streets, a ship’s decks. Each map gets a page of its own.</p>}
    </section>
  );
}
