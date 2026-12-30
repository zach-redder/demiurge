"use client";

import { ArrowLeftIcon, ArrowsInIcon, ArrowsOutIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FlagDialog } from "@/components/entry/flags";
import { IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { SaveIndicator } from "@/components/ui/feedback";
import { Tooltip } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { useShell, useWorld } from "@/components/world/context";
import { WorkStore } from "@/lib/work-store";
import { workspaceOf, workspaces } from "@/lib/work";
import { flagSpot } from "@/server/actions/entries";
import type { WorkData, WorkPart } from "@/server/world/work";
import { WorkCtx, type WorkValue } from "./context";
import { viewsOf } from "./views";

export type Start = { view: string | null; part: string | null };

export function Workspace({ data, start }: { data: WorkData; start: Start }) {
  const toast = useToast(), { typeOf, lookOf, types } = useWorld(), { slot, focus, setFocus } = useShell();
  const [store] = useState(() => new WorkStore(data, { fetch: (u, i) => fetch(u, i), store: localStorage, wait: (f, ms) => setTimeout(f, ms), typeIdOf: (k) => types.find((t) => t.key === k)?.id, refused: (m) => toast({ title: "That change wasn’t saved", description: m, error: true }) }));
  const s = useSyncExternalStore(store.subscribe, store.snapshot), root = s.parts.find((p) => p.id === s.id)!, kind = workspaceOf(typeOf(root.typeId), root), views = viewsOf(kind);
  const [at, setAt] = useState(start), view = views.find((v) => v.value === at.view) ?? views[0], [flagging, setFlagging] = useState<WorkPart | null>(null);
  const go = useCallback<WorkValue["go"]>((to) => setAt((a) => ({ ...a, ...to })), []);

  // The address always names what's open, so a reload or a saved link comes back to it.
  useEffect(() => {
    const q = new URLSearchParams(); if (at.view) q.set("view", at.view); if (at.part) q.set("part", at.part);
    const next = `/e/${s.id}/work${q.size ? `?${q}` : ""}`; if (window.location.pathname + window.location.search !== next) window.history.replaceState(null, "", next);
  }, [at, s.id]);
  useEffect(() => {
    store.start(); void store.reload();
    const hide = () => { if (document.visibilityState === "hidden") void store.flush(true); }, leave = (e: BeforeUnloadEvent) => { if (store.unsaved) { void store.flush(true); if (store.status !== "saving") e.preventDefault(); } }, back = () => store.retry();
    document.addEventListener("visibilitychange", hide); window.addEventListener("beforeunload", leave); window.addEventListener("online", back);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("beforeunload", leave); window.removeEventListener("online", back); void store.flush(); };
  }, [store]);

  const value: WorkValue = { store, s, root, kind, view: view.value, part: at.part, go, flag: setFlagging };
  return (
    <WorkCtx value={value}>
      <main data-accent={lookOf(root).accent} className="@container pb-24">
        {slot && createPortal(<SaveIndicator state={store.status} />, slot)}
        <div className={cx("px-4 pt-4 md:px-6", focus && "pt-8")}>
          <header className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            {!focus && <>
              <div className="flex min-w-0 grow items-center gap-2">
                <Tooltip label="Back to the page"><Link href={`/e/${root.id}`} aria-label="Back to the page" className="grid size-control shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-raised hover:text-text max-md:size-touch"><ArrowLeftIcon aria-hidden className="size-icon" /></Link></Tooltip>
                <h1 className="truncate font-reading text-title-sm font-semibold">{root.title || "Untitled"}</h1><span className="shrink-0 text-ui-sm text-muted">{workspaces[kind]}</span>
              </div>
              <nav aria-label="Views" className="flex max-w-full overflow-x-auto max-md:order-last max-md:w-full">
                {views.map((v) => <button key={v.value} type="button" aria-current={v === view ? "page" : undefined} onClick={() => go({ view: v.value })} className="h-control shrink-0 rounded-control px-3 text-ui-sm text-muted transition-colors hover:text-text aria-[current=page]:bg-raised aria-[current=page]:text-text max-md:h-touch">{v.label}</button>)}
              </nav>
            </>}
            {focus && <h1 className="sr-only">{root.title || "Untitled"}</h1>}
            <Tooltip label={focus ? "Leave focus" : "Focus"} keys="Ctrl Shift F"><IconButton label={focus ? "Leave focus" : "Focus on the text"} aria-pressed={focus} className="ml-auto" onClick={() => setFocus(!focus)}>{focus ? <ArrowsInIcon /> : <ArrowsOutIcon />}</IconButton></Tooltip>
          </header>
          {view.show()}
        </div>
        {flagging && <FlagDialog about={flagging.title || "Untitled"} onClose={() => setFlagging(null)} onSave={async (k, note) => { await store.flush(); await flagSpot({ entryId: flagging.id, kind: k, note, place: "entry" }); void store.reload(); }} />}
      </main>
    </WorkCtx>
  );
}
