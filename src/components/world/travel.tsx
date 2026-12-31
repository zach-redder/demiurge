"use client";

import { useSyncExternalStore, ViewTransition, type MouseEvent, type ReactNode } from "react";
import { Cover as CoverBand } from "@/components/entry/cover";
import { cx } from "@/components/ui/cx";
import { EntryCard, EntryTitle, TypeMark, type TypeLook } from "@/components/ui/entry";
import { Skeleton } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { tinted, type Cover } from "@/lib/tint";
import { useWorld, type Brief } from "./context";
import { PageSkeleton } from "./page-skeleton";

/** The page on its way in: what its card already knew, shown until the rest arrives. */
type Leaving = { /** The card that was pressed; the same page can be on two */ card: string; id: string; title: string; type: TypeLook; imageId: string | null; cover: Cover | null };
let leaving: Leaving | null = null;
const watching = new Set<() => void>(), set = (l: Leaving | null) => { if (leaving !== l) { leaving = l; watching.forEach((f) => f()); } };
const watch = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
const useLeaving = () => useSyncExternalStore(watch, () => leaving, () => null);
/** The page has arrived, or the owner has done something else. */
export const arrived = () => set(null);

/** A page's face: its picture, its cover or its mark. The one on the card and the one on the page are the same thing, so the first grows into the second. */
export const Face = ({ id, on = true, children }: { id: string; on?: boolean; children: ReactNode }) => <ViewTransition name={on ? `face-${id}` : undefined} share={on ? "morph" : "none"} default="none">{children}</ViewTransition>;

/** A page as a card anywhere in the world. */
export function PageCard({ page, place = "" }: { page: Brief; /** Told apart when a page is on the same screen twice */ place?: string }) {
  const { lookOf } = useWorld(), type = lookOf(page), card = `${place}${page.id}`, on = useLeaving()?.card === card, title = page.title || "Untitled", art = page.imageId ?? page.cover?.id ?? null;
  const go = (e: MouseEvent) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) set({ card, id: page.id, title, type, imageId: page.imageId, cover: page.cover ?? null }); };
  return (
    <EntryCard href={`/e/${page.id}`} title={title} type={type} summary={page.summary} canon={page.canon} tint={page.cover?.tint} onClick={go}
      face={<Face id={page.id} on={on}>{art ? <Picture id={art} alt="" style={page.imageId ? undefined : { objectPosition: `50% ${page.cover?.y ?? 50}%` }} className="size-16 shrink-0 rounded-control border border-accent-line object-cover" /> : <span className="block size-8 shrink-0"><TypeMark type={type} /></span>}</Face>} />
  );
}

/** Stands in for a page while it loads. Coming from a card, its name and picture are already in their places. */
export function EntrySkeleton() {
  const l = useLeaving(); if (!l) return <PageSkeleton />;
  return (
    <div data-accent={l.type.accent} style={tinted(l.cover)} className="@container relative isolate">
      {l.cover && (l.imageId ? <CoverBand cover={l.cover} /> : <Face id={l.id}><CoverBand cover={l.cover} /></Face>)}
      <div role="status" aria-label="Loading" className={cx("mx-auto max-w-page px-4 md:px-12", l.cover ? "pt-under-cover" : "pt-8")}>
        <div className="flex items-start gap-4">
          <div className="pt-1 max-md:hidden">{l.imageId || l.cover ? <TypeMark type={l.type} size="lg" /> : <Face id={l.id}><span className="block"><TypeMark type={l.type} size="lg" /></span></Face>}</div>
          <EntryTitle as="p" size="lg" title={l.title} type={l.type} />
        </div>
        <div className="mt-24 grid gap-8 @split:grid-cols-3"><div className="@split:order-last">{l.imageId ? <Face id={l.id}><Picture id={l.imageId} alt="" loading="eager" className="w-full rounded-card border shadow-lit" /></Face> : <Skeleton className="h-menu" />}</div><div className="@split:col-span-2"><Skeleton className="h-list" /></div></div>
      </div>
    </div>
  );
}
