"use client";

import { Command } from "cmdk";
import { MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { Dialog as RDialog } from "radix-ui";
import { useEffect, useState } from "react";
import { returnFocus } from "@/components/ui/return-focus";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icon";
import { dialogBox } from "@/components/ui/overlays";
import { call, toParams } from "@/lib/api";
import type { ViewFilters } from "@/lib/world";
import { standsAlone } from "@/lib/work";
import { createPage } from "@/server/actions/entries";
import type { Hit } from "@/server/world/search";
import { useWorld, type Brief } from "./context";

/** Results for what's typed so far. The previous ones stay up while new ones load, so the list doesn't flicker. */
export function useSearch(q: string, filters: ViewFilters & { limit?: number }, on = true) {
  const [state, setState] = useState<{ items: Hit[]; loading: boolean; failed: boolean; for: string }>({ items: [], loading: true, failed: false, for: "" });
  const params = toParams({ limit: 12, ...filters, q: q.trim() }).toString();
  useEffect(() => {
    if (!on) return;
    const stop = new AbortController(), wait = setTimeout(() => {
      call<{ items: Hit[] }>(`/api/search?${params}`, { signal: stop.signal }).then((r) => setState({ items: r?.items ?? [], loading: false, failed: false, for: params })).catch(() => { if (!stop.signal.aborted) setState({ items: [], loading: false, failed: true, for: params }); });
    }, 80);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [params, on]);
  return { ...state, loading: state.loading || state.for !== params };
}

export const row = "flex min-h-control cursor-pointer items-center gap-3 rounded-control px-2 py-1 text-ui-sm max-md:min-h-touch data-[selected=true]:bg-raised data-[selected=true]:text-text";
export function HitRow({ hit, note }: { hit: Brief & { excerpt?: string | null }; note?: string }) {
  const look = useWorld().lookOf(hit);
  return (
    <>
      <span data-accent={look.accent} className="text-accent"><Icon name={look.icon} className="size-icon" /></span>
      <span className="min-w-0 grow"><span className="block truncate">{hit.title}</span>{hit.excerpt && <span className="block truncate text-ui-xs text-muted">{hit.excerpt.replace(/[⟦⟧]/g, "")}</span>}</span>
      <span className="shrink-0 text-ui-xs text-faint">{note ?? look.name}</span>
    </>
  );
}

/** Finds a page by name, or makes one on the spot. */
export function PagePicker({ open, onOpenChange, title, onPick, filters = {}, exclude = [], createAs, canCreate = true, start = "" }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; onPick: (entry: { id: string; title: string }) => void;
  filters?: ViewFilters; exclude?: string[]; createAs?: string[]; canCreate?: boolean; /** What to look for at first */ start?: string;
}) {
  const [q, setQ] = useState(start), [choosing, setChoosing] = useState(false), [error, setError] = useState(false);
  const { types } = useWorld(), { items, loading, failed } = useSearch(q, filters, open), name = q.trim();
  const shown = items.filter((i) => !exclude.includes(i.id)), exact = items.some((i) => i.title.toLowerCase() === name.toLowerCase());
  const done = (e: { id: string; title: string }) => { onOpenChange(false); setQ(""); setChoosing(false); onPick(e); };
  const create = async (typeId: string) => { try { setError(false); done(await createPage({ typeId, title: name, stub: true })); } catch { setError(true); } };
  const options = createAs?.length ? types.filter((t) => createAs.includes(t.id) && standsAlone(t)) : types.filter((t) => standsAlone(t));
  return (
    <RDialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setQ(""); setChoosing(false); } }}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <RDialog.Content {...returnFocus} aria-describedby={undefined} className={cx(dialogBox, "max-w-palette overflow-hidden")}>
          <RDialog.Title className="px-4 pt-4 text-ui-sm font-medium">{choosing ? `What is “${name}”?` : title}</RDialog.Title>
          {/* A list of its own for each step: the name typed in the first must not filter the types in the second. */}
          <Command key={choosing ? "type" : "page"} label={title} shouldFilter={choosing} loop>
            {!choosing && (
              <div className="flex items-center gap-3 border-b px-4">
                <MagnifyingGlassIcon aria-hidden className="size-icon text-muted" />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Type a name" className="h-12 grow bg-transparent text-ui outline-none" />
              </div>
            )}
            {choosing && <div className="border-b px-4"><Command.Input autoFocus placeholder="Choose a type" className="h-12 w-full bg-transparent text-ui outline-none" /></div>}
            <Command.List className="max-h-list overflow-y-auto p-2">
              {choosing ? options.map((t) => (
                <Command.Item key={t.id} value={`${t.name} ${t.id}`} className={row} onSelect={() => void create(t.id)}>
                  <span data-accent={t.accent} className="text-accent"><Icon name={t.icon} /></span>{t.name}
                </Command.Item>
              )) : (
                <>
                  {shown.map((i) => <Command.Item key={i.id} value={i.id} className={row} onSelect={() => done(i)}><HitRow hit={i} /></Command.Item>)}
                  {canCreate && options.length > 0 && name && !exact && !loading && (
                    <Command.Item value="create" className={row} onSelect={() => (options.length === 1 ? void create(options[0].id) : setChoosing(true))}>
                      <PlusIcon aria-hidden className="size-icon text-brass" />Create “{name}”
                    </Command.Item>
                  )}
                  {!shown.length && !loading && (!name || !canCreate || !options.length) && <p className="p-3 text-ui-sm text-muted">{failed ? "The search didn’t go through. Check your connection." : name ? "Nothing has that name." : "Nothing here yet. Type a name to create a page."}</p>}
                </>
              )}
              {error && <p role="alert" className="p-3 text-ui-sm text-danger">That page wasn’t created. Try again.</p>}
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
