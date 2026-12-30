"use client";

import { useEffect, useState } from "react";
import { cx } from "@/components/ui/cx";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { RadioGroup } from "@/components/ui/inputs";
import { Popover } from "@/components/ui/overlays";
import { comicPages, layoutFor, mirrored, pageLayouts, withLayout, type PageLayout } from "@/lib/craft";
import type { Doc } from "@/lib/doc";
import { childrenOf } from "@/lib/work-state";
import { useFacts, useWork } from "./context";

/** A page's panels as they'd sit on paper. Panels are numbered in reading order. */
export function PageSketch({ layout, rtl, panels, className }: { layout: PageLayout; rtl?: boolean; panels?: string[]; className?: string }) {
  return (
    <div className={cx("relative aspect-2/3 bg-raised", className)}>
      {layout.panels.map((b, i) => { const [x, y, w, h] = rtl ? mirrored(b) : b; return (
        <div key={i} className="absolute p-px" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}>
          <div className={cx("h-full w-full overflow-hidden border border-control bg-canvas", panels && "p-1")}>{panels && <><span className={cx("float-left mr-1 text-ui-xs font-semibold", panels[i] === undefined ? "text-ember" : "text-brass")}>{i + 1}</span><span className="text-ui-xs text-muted">{panels[i] ?? "Not written"}</span></>}</div>
        </div>); })}
    </div>
  );
}
/** Every page of the script as a small sketch, two facing pages at a time as a book opens. */
export function ComicPages() {
  const { store, s, root, part, go } = useWork(), { title } = useFacts(), drafts = childrenOf(s, root.id, "draft"), draft = drafts.find((d) => d.id === part) ?? drafts.at(-1), id = draft?.id, rtl = root.work.reading === "rtl", round = s.rounds[id ?? ""] ?? 0;
  const [read, setRead] = useState<{ id: string; round: number; body: Doc | null | "failed" } | null>(null), [tries, setTries] = useState(0);
  useEffect(() => { if (!id) return; let on = true; store.text(id).then((body) => { if (on) setRead({ id, round, body }); }, () => { if (on) setRead({ id, round, body: "failed" }); }); return () => { on = false; }; }, [id, store, round, tries]);
  if (!draft) return <EmptyState icon="book" title="No pages yet" action={<Button look="primary" onClick={() => go({ view: "script" })}>Write the script</Button>}>Each page in the script gets a sketch here, with a layout that fits its panels.</EmptyState>;
  if (!read || read.id !== id) return <Skeleton className="h-list w-full" />;
  if (read.body === "failed") return <ErrorState title="The script didn’t load" action={<Button onClick={() => { setRead(null); setTries((n) => n + 1); }}>Try again</Button>}>Check your connection. Nothing is lost.</ErrorState>;
  const body = read.body, pages = comicPages(body);
  const choose = (index: number, layout: string | null) => { if (!body) return; const next = withLayout(body, index, layout); setRead({ id: draft.id, round, body: next }); store.keepText(draft.id, next); store.bodyChanged(draft.id, () => next); };
  return (
    <div className="mx-auto max-w-page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><p className="text-ui-sm text-muted">{title(draft)}, {pages.length} {pages.length === 1 ? "page" : "pages"}</p><RadioGroup label="Reading direction" value={rtl ? "rtl" : "ltr"} onValueChange={(v) => store.save(root.id, { work: { reading: v as "ltr" | "rtl" } })} options={[{ value: "ltr", label: "Left to right" }, { value: "rtl", label: "Right to left" }]} className="flex gap-4" /></div>
      {!pages.length && <p className="text-ui-sm text-muted">This draft has no pages yet. Start a line in the script and choose Page.</p>}
      <ol dir={rtl ? "rtl" : "ltr"} className="grid gap-x-6 gap-y-8 @palette:grid-cols-2 @split:grid-cols-3 @page:grid-cols-4">{pages.map((p) => { const layout = layoutFor(p.panels.length, p.layout), off = layout.panels.length !== Math.max(1, p.panels.length); return (
        <li key={p.n} dir="ltr" className="grid content-start gap-2">
          <PageSketch layout={layout} rtl={rtl} panels={p.panels} />
          <p className="text-ui-sm"><b className="font-medium">Page {p.n}</b> <span className="text-muted">{p.text}</span></p>
          {off && <p className="text-ui-xs text-ember">{p.panels.length} written, {layout.panels.length} drawn</p>}
          {p.index >= 0 && <Popover trigger={<Button size="sm" className="justify-self-start">{layout.name}</Button>} aria-label={`Layout of page ${p.n}`} className="w-aside max-w-full">
            <ul className="grid max-h-list grid-cols-4 gap-3 overflow-y-auto p-1">{pageLayouts.map((l) => <li key={l.id}><button type="button" aria-pressed={l.id === layout.id} onClick={() => choose(p.index, l.id)} className="grid w-full gap-1 rounded-control text-ui-xs text-muted outline-offset-2 transition-colors hover:text-text aria-pressed:text-brass"><PageSketch layout={l} rtl={rtl} className="w-full" />{l.name}</button></li>)}</ul>
            {p.layout && <Button size="sm" look="quiet" className="mt-2" onClick={() => choose(p.index, null)}>Fit to the panels</Button>}
          </Popover>}
        </li>); })}</ol>
    </div>
  );
}
