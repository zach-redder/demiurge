"use client";

import { ArrowLeftIcon, ArrowsInIcon, ArrowsOutIcon, DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import { keptWork, usePresenting } from "@/components/world/presenting";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FlagDialog } from "@/components/entry/flags";
import { IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { SaveIndicator } from "@/components/ui/feedback";
import { Tooltip } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { Field, Input } from "@/components/ui/inputs";
import { useShell, useWorld } from "@/components/world/context";
import { ExportDialog } from "@/components/world/export-dialog";
import { childrenOf, treeOf } from "@/lib/work-state";
import { WorkStore } from "@/lib/work-store";
import { workspaceOf, workspaces } from "@/lib/work";
import { flagSpot } from "@/server/actions/entries";
import type { WorkData, WorkPart } from "@/server/world/work";
import { WorkCtx, type WorkValue } from "./context";
import { languageViews, lookViews, viewsOf } from "./views";

export type Start = { view: string | null; part: string | null };

export function Workspace({ data, start }: { data: WorkData; start: Start }) {
  const presenting = usePresenting(), toast = useToast(), { typeOf, lookOf, types } = useWorld(), { slot, focus, setFocus } = useShell();
  const [store] = useState(() => new WorkStore(data, { fetch: (u, i) => fetch(u, i), store: keptWork(presenting), wait: (f, ms) => setTimeout(f, ms), typeIdOf: (k) => types.find((t) => t.key === k)?.id, refused: (m) => toast({ title: "That change wasn’t saved", description: m, error: true }) }));
  const s = useSyncExternalStore(store.subscribe, store.snapshot), root = s.parts.find((p) => p.id === s.id)!, kind = workspaceOf(typeOf(root.typeId), root), type = typeOf(root.typeId), look = type?.key !== "piece", views = look ? (type?.layout === "language" ? languageViews : lookViews) : viewsOf(kind);
  const [at, setAt] = useState(() => ({ ...start, view: start.view ?? (s.parts.find((p) => p.id === start.part)?.key === "phrase" ? "phrases" : null) })), view = views.find((v) => v.value === at.view) ?? views[0], [flagging, setFlagging] = useState<WorkPart | null>(null), [taking, setTaking] = useState(false);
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

  // Drafts and episodes can leave one at a time; what's open now is offered first.
  const scripts = kind === "show" ? treeOf(s, root.id).filter((p) => p.key === "episode") : childrenOf(s, root.id, "draft"), open = scripts.find((p) => p.id === at.part) ?? (kind === "show" ? undefined : scripts.at(-1)), signed = kind === "manuscript" || kind === "handbook" || scripts.length > 0;
  const choices = scripts.length ? [...(kind === "show" ? [{ value: "all", label: "Every episode with a script" }] : []), ...scripts.map((p) => ({ value: p.id, label: p.title || "Untitled" }))].sort((a, b) => Number(b.value === open?.id) - Number(a.value === open?.id)) : undefined;

  const value: WorkValue = { store, s, root, kind, view: view.value, part: at.part, go, flag: setFlagging };
  return (
    <WorkCtx value={value}>
      <main data-accent={lookOf(root).accent} className="@container pb-24">
        {slot && !presenting && createPortal(<SaveIndicator state={store.status} />, slot)}
        <div className={cx("px-4 pt-4 md:px-6", focus && "pt-8")}>
          <header className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            {!focus && <>
              <div className="flex min-w-0 grow items-center gap-2">
                <Tooltip label="Back to the page"><Link href={`/e/${root.id}`} aria-label="Back to the page" className="grid size-control shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-raised hover:text-text max-md:size-touch"><ArrowLeftIcon aria-hidden className="size-icon" /></Link></Tooltip>
                <h1 className="truncate font-reading text-title-sm font-semibold">{root.title || "Untitled"}</h1><span className="shrink-0 text-ui-sm text-muted max-md:hidden">{look ? (type?.layout === "style" ? "Style guide" : view.value === "look" ? "Reference sheet" : type?.name) : workspaces[kind]}</span>
              </div>
              {views.length > 1 && <nav aria-label="Views" className="flex max-w-full overflow-x-auto max-md:order-last max-md:w-full">
                {views.map((v) => <button key={v.value} type="button" aria-current={v === view ? "page" : undefined} onClick={() => go({ view: v.value })} className="h-control shrink-0 rounded-control px-3 text-ui-sm text-muted transition-colors hover:text-text aria-[current=page]:bg-raised aria-[current=page]:text-text max-md:h-touch">{v.label}</button>)}
              </nav>}
            </>}
            {focus && <h1 className="sr-only">{root.title || "Untitled"}</h1>}
            {!focus && !look && <Tooltip label="Export"><IconButton label="Export" className="ml-auto" onClick={() => setTaking(true)}><DownloadSimpleIcon /></IconButton></Tooltip>}
            {!look && <Tooltip label={focus ? "Leave focus" : "Focus"} keys="Ctrl Shift F"><IconButton label={focus ? "Leave focus" : "Focus on the text"} aria-pressed={focus} className={focus ? "ml-auto" : "max-md:hidden"} onClick={() => setFocus(!focus)}>{focus ? <ArrowsInIcon /> : <ArrowsOutIcon />}</IconButton></Tooltip>}
          </header>
          {view.show()}
        </div>
        {taking && <ExportDialog open onOpenChange={setTaking} id={root.id} what="work" choices={choices} secrets={!signed} before={async () => { if (!(await store.flush())) throw new Error("Your last changes haven’t been saved yet, so the file would miss them. Try again in a moment."); }}>
          {signed && <Field label="Your name as it should appear" help="On the title page. Leave it empty to go without.">{(c) => <Input {...c} maxLength={500} value={root.work.cover?.byline ?? ""} onChange={(e) => store.save(root.id, { work: { cover: { subtitle: root.work.cover?.subtitle ?? "", byline: e.target.value } } })} />}</Field>}
        </ExportDialog>}
        {flagging && <FlagDialog about={flagging.title || "Untitled"} onClose={() => setFlagging(null)} onSave={async (k, note) => { await store.flush(); await flagSpot({ entryId: flagging.id, kind: k, note, place: "entry" }); void store.reload(); }} />}
      </main>
    </WorkCtx>
  );
}
