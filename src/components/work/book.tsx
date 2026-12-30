"use client";

import { useEffect, useState } from "react";
import { RichText } from "@/components/editor/rich-text";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { Select } from "@/components/ui/pickers";
import { call } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import type { MapData } from "@/server/world/map";
import Link from "next/link";
import { QuietInput } from "@/components/entry/quiet";
import { useFacts, useWork } from "./context";
import { Pages, Pictures, usePicks } from "./picks";

export function HandbookContents() {
  const { store, root } = useWork(), cover = root.work.cover ?? { subtitle: "", byline: "" }, save = (patch: Partial<typeof cover>) => store.save(root.id, { work: { cover: { ...cover, ...patch } } });
  return (
    <div className="mx-auto grid max-w-focus grid-cols-1 gap-8">
      <section aria-label="Cover" className="rounded-card border bg-panel px-6 py-4 shadow-lit"><h2 className="mb-2 text-ui-sm text-muted">On the cover</h2><p className="font-reading text-title-sm font-semibold">{root.title || "Untitled"}</p><div><QuietInput aria-label="Subtitle" placeholder="Subtitle" maxLength={500} value={cover.subtitle} onChange={(e) => save({ subtitle: e.target.value })} /><QuietInput aria-label="Byline" placeholder="Byline" maxLength={500} value={cover.byline} onChange={(e) => save({ byline: e.target.value })} className="text-muted" /></div></section>
      <Pages slot="chapter" icon="book" words={{ title: "An empty book", empty: "Choose pages from anywhere in the world. The handbook always shows them as they are now.", note: "A line to introduce it", add: "Add a page" }} />
    </div>
  );
}
type Full = { title: string; summary: string; imageId: string | null; body: Doc | null };
function Chapter({ id, note, n }: { id: string; note: string; n: number }) {
  const [page, setPage] = useState<Full | "failed" | null>(null);
  useEffect(() => { let on = true; call<Full>(`/api/entries/${id}?full`).then((p) => { if (on) setPage(p); }, () => { if (on) setPage("failed"); }); return () => { on = false; }; }, [id]);
  if (page === "failed") return <ErrorState title="This page didn’t load">It may be in the trash.</ErrorState>;
  if (!page) return <Skeleton className="h-list w-full" />;
  return <article className="border-t pt-12"><p className="mb-1 text-ui-sm tabular-nums text-faint">{n}</p><h2 className="mb-2 font-reading text-title font-semibold">{page.title}</h2>{note && <p className="mb-4 font-reading text-prose italic text-muted">{note}</p>}{page.imageId && <Picture id={page.imageId} alt="" className="mb-6 w-full rounded-card border" />}{page.summary && <p className="mb-4 font-reading text-prose">{page.summary}</p>}{page.body && <RichText value={page.body} label={page.title} editable={false} />}</article>;
}
/** The handbook as a reader meets it, from the pages as they are this minute. */
export function HandbookPreview() {
  const { root, go, s } = useWork(), { list } = usePicks(root.id, "chapter"), cover = root.work.cover;
  if (!list.length) return <EmptyState icon="book" title="Nothing to read yet" action={<Button onClick={() => go({ view: "contents" })}>Choose its pages</Button>}>The book is made from the pages you choose.</EmptyState>;
  return <div className="mx-auto grid max-w-measure gap-12"><header className="py-16 text-center"><h1 className="font-reading text-title font-semibold">{root.title}</h1>{cover?.subtitle && <p className="mt-2 font-reading text-prose text-muted">{cover.subtitle}</p>}{cover?.byline && <p className="mt-8 text-ui text-muted">{cover.byline}</p>}</header><nav aria-label="Contents"><h2 className="mb-2 font-display text-section font-semibold">Contents</h2><ol className="font-reading text-prose">{list.map((p, i) => <li key={p.id}><span className="mr-3 tabular-nums text-faint">{i + 1}</span>{s.pages.find((x) => x.id === p.targetId)?.title}</li>)}</ol></nav>{list.map((p, i) => <Chapter key={p.id} id={p.targetId} note={p.note} n={i + 1} />)}</div>;
}
/** A map as a product: which view of the world it shows, and pictures of it. */
export function MapProduct() {
  const { store, root } = useWork(), { title } = useFacts(), [views, setViews] = useState<{ id: string; name: string }[] | "failed" | null>(null), chosen = root.work.mapView ?? "";
  useEffect(() => { let on = true; call<MapData>("/api/map").then((m) => { if (on) setViews(m.views.map((v) => ({ id: v.id, name: v.name }))); }, () => { if (on) setViews("failed"); }); return () => { on = false; }; }, []);
  return (
    <div className="mx-auto grid max-w-page gap-12">
      <section aria-labelledby="which"><h2 id="which" className="mb-3 font-display text-section font-semibold">What it shows</h2>
        {views === "failed" ? <p className="text-ui-sm text-muted">The map’s views didn’t load. Check your connection and open this again.</p> : !views ? <Skeleton className="h-control w-menu" /> : views.length ? <div className="flex flex-wrap items-center gap-3"><div className="w-menu"><Select aria-label="Map view" placeholder="Choose a view" value={chosen} onValueChange={(v) => store.save(root.id, { work: { mapView: v } })} options={views.map((v) => ({ value: v.id, label: v.name }))} /></div>{chosen && <Button asChild><Link href={`/map?v=${chosen}`}>Open it on the map</Link></Button>}</div>
          : <p className="max-w-measure text-ui-sm text-muted">Save a view on <Link href="/map" className="text-brass underline underline-offset-4">the map</Link> first: what’s shown, from where, and in which year. Then {title(root)} can use it.</p>}</section>
      <section aria-labelledby="prints"><h2 id="prints" className="mb-3 font-display text-section font-semibold">Finished maps</h2><Pictures sourceId={root.id} slot="map" words={{ title: "No finished maps yet", empty: "Add the drawn or exported map, with its size and what it’s for.", note: "What it’s for", spot: "Size and paper", add: "Add a map" }} /></section>
    </div>
  );
}
