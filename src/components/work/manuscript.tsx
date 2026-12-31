"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BeatTag } from "@/components/story/beats";
import { Button } from "@/components/ui/button";
import { Desk } from "./desk";
import { cx } from "@/components/ui/cx";
import { EmptyState, Progress } from "@/components/ui/feedback";
import { childrenOf, treeOf, wordsIn } from "@/lib/work-state";
import { partsIn, type ScriptMode } from "@/lib/work";
import type { WorkPart } from "@/server/world/work";
import { Binder, useTreeSort } from "./binder";
import { nounOf, useFacts, usePartMenu, useWork } from "./context";
import { useWorld } from "@/components/world/context";
import { PartCard, PartMenu, PartTitle } from "./part-card";
import { PartNotice, PartText } from "./part-text";
import { ScriptText } from "./script";

export function Target({ words, target, label = "Word target" }: { words: number; target: number; label?: string }) {
  return target ? <div className="grid gap-1"><Progress label={label} value={Math.min(100, Math.round((words / target) * 100))} /><p className="text-ui-xs tabular-nums text-muted">{words.toLocaleString()} of {target.toLocaleString()} words</p></div> : <p className="text-ui-xs tabular-nums text-muted">{words.toLocaleString()} {words === 1 ? "word" : "words"}</p>;
}

/** One scene or chapter at a time, with its card beside it. */
export function Write({ mode = "prose", binder, placeholder = "Write, or type [[ to link a page", empty = "Write in small parts and arrange them later. Nothing has to be in order yet." }: { mode?: ScriptMode; binder: string; placeholder?: string; empty?: string }) {
  const { s, root, kind, part, go, store } = useWork(), { typeOf, types } = useWorld(), { number } = useFacts(), kinds = partsIn[`piece:${kind}`] ?? [];
  const all = treeOf(s, root.id).slice(1).filter((p) => p.key !== null && (kinds.includes(p.key) || Object.values(partsIn).some((l) => l.includes(p.key!)))), now = all.find((p) => p.id === part) ?? all.find((p) => p.key === kinds.at(-1)) ?? all[0];
  useEffect(() => { if (now && now.id !== part) go({ part: now.id }); }, [now, part, go]);
  if (!now) return <Desk><EmptyState icon="feather" title="A blank page" action={<Button data-edits look="primary" onClick={() => go({ part: store.add(kinds.at(-1)!, root.id) })}><PlusIcon aria-hidden className="size-4" />Add a {nounOf(types.find((t) => t.key === kinds.at(-1)))}</Button>}>{empty}</EmptyState></Desk>;
  const i = all.indexOf(now), scene = now.key === "scene" || now.key === "episode", label = `Text of ${now.title || `this ${nounOf(typeOf(now.typeId))}`}`;
  return (
    <Desk leftName={binder} left={(close) => <Binder label={binder} onOpen={close} />} right={<PartCard part={now} times={scene} beats={scene} summary={scene ? "What happens" : "What this holds"} />}>
      {!(mode !== "prose" && now.key === "episode") && <PartNotice id={now.id} />}
      <header className="mb-6 flex items-start gap-3"><div className="min-w-0 grow"><PartTitle part={now} /></div><div data-aids><PartMenu part={now} /></div></header>
      {mode !== "prose" && now.key === "episode" ? <ScriptText key={now.id} part={now} mode={mode} label={label} /> : <PartText key={now.id} id={now.id} label={label} placeholder={placeholder} className="max-w-measure" />}
      <footer data-aids className="mt-12 flex max-w-measure flex-wrap items-end justify-between gap-4 border-t pt-4">
        <div className="w-menu"><Target words={wordsIn(s, now.id)} target={number(now, "word_target")} /></div>
        <div className="flex gap-2">{all[i - 1] && <Button size="sm" look="quiet" onClick={() => go({ part: all[i - 1].id })}>Previous</Button>}{all[i + 1] && <Button size="sm" look="quiet" onClick={() => go({ part: all[i + 1].id })}>Next</Button>}</div>
      </footer>
    </Desk>
  );
}

/** Shows its text only near the screen, and keeps the height it had, so a whole novel can be one page. */
function Near({ words, children, label }: { words: number; children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null), [near, setNear] = useState(false), [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current!, watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) return setNear(true);
      // What's being written stays, however far the page is scrolled.
      if (el.contains(document.activeElement)) return;
      setNear((was) => { if (was && el.offsetHeight) setHeight(el.offsetHeight); return false; });
    }, { rootMargin: "100% 0px" });
    watch.observe(el); return () => watch.disconnect();
  }, []);
  // About eleven words to a line, before the real height is known.
  return <div ref={box} aria-label={label} role="group" style={near ? undefined : { minHeight: height ? `${height}px` : `calc(${Math.ceil(words / 11)} * var(--text-prose--line-height))` }}>{near && children}</div>;
}
export function ReadThrough() {
  const { s, root, go } = useWork(), { title } = useFacts(), parts = treeOf(s, root.id).slice(1).filter((p) => p.key === "chapter" || p.key === "scene");
  if (!parts.length) return <EmptyState icon="book" title="Nothing to read yet" action={<Button onClick={() => go({ view: "write" })}>Start writing</Button>}>Every chapter and scene appears here as one long page you can edit.</EmptyState>;
  return (
    <div className="mx-auto max-w-measure">
      {parts.map((p, i) => (
        <section key={p.id} aria-label={title(p)}>
          {p.key === "chapter" ? <h2 className={cx("mb-6 font-reading text-title font-semibold", i > 0 && "mt-24")}>{title(p)}</h2> : i > 0 && parts[i - 1].key === "scene" && parts[i - 1].parentId === p.parentId && <p aria-hidden className="my-8 text-center text-faint">⁂</p>}
          <PartNotice id={p.id} />
          {(p.key === "scene" || p.words > 0) && <Near words={p.words} label={title(p)}><PartText id={p.id} label={`Text of ${title(p)}`} placeholder={p.title ? `Write “${p.title}”` : "Write this scene"} /></Near>}
        </section>
      ))}
    </div>
  );
}

/** Scenes as cards under their chapters. */
export function Board({ columns, cards }: { columns: string; cards: string }) {
  const { store, s, root, go } = useWork(), { title, number, linked } = useFacts(), { keys } = usePartMenu(), { types } = useWorld(), sort = useTreeSort("board"), side = useTreeSort("board", true);
  const cols = childrenOf(s, root.id, columns), loose = childrenOf(s, root.id, cards), cardName = nounOf(types.find((t) => t.key === cards)), colName = nounOf(types.find((t) => t.key === columns));
  const card = (p: WorkPart) => {
    const people = [...linked(p, "pov"), ...linked(p, "place")].flatMap((id) => s.pages.find((x) => x.id === id)?.title ?? []), beats = s.beats.filter((b) => b.partId === p.id), target = number(p, "word_target");
    return (
      <li key={p.id} {...sort.row(p.id)} onKeyDown={keys(p)} className="sortable group relative cursor-grab rounded-card border bg-panel p-3 shadow-lit transition-colors hover:border-control">
        <div className="flex items-start gap-1"><button type="button" onClick={() => go({ view: "write", part: p.id })} className={cx("min-w-0 grow rounded-control text-left text-ui-sm font-medium transition-colors hover:text-brass", !p.title && "text-faint")}>{title(p)}</button><PartMenu part={p} className="-mr-2 -mt-2 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100" /></div>
        {p.summary && <p className="mt-1 line-clamp-4 text-ui-sm text-muted">{p.summary}</p>}
        {people.length > 0 && <p className="mt-2 text-ui-xs text-muted">{people.join(", ")}</p>}
        {beats.length > 0 && <ul className="mt-2 grid gap-1 text-ui-xs">{beats.map((b) => <li key={b.id} className="flex items-center gap-2"><BeatTag kind={b.kind} /><span className="truncate text-muted">{b.source.title}</span></li>)}</ul>}
        <div className="mt-2">{target ? <Target words={p.words} target={target} label={`Words in ${title(p)}`} /> : <p className="text-ui-xs tabular-nums text-faint">{p.words.toLocaleString()} words</p>}</div>
      </li>
    );
  };
  const column = (p: WorkPart | null, list: WorkPart[]) => (
    <li key={p?.id ?? "loose"} {...(p ? side.row(p.id) : {})} className="sortable relative w-list shrink-0 self-start rounded-card bg-canvas">
      <div className="mb-2 flex items-center gap-1" onKeyDown={p ? keys(p) : undefined}>{p ? <><div className="min-w-0 grow pl-2"><PartTitle part={p} className="text-ui font-semibold" /></div><span className="text-ui-xs tabular-nums text-faint">{wordsIn(s, p.id).toLocaleString()}</span><PartMenu part={p} /></> : <h2 className="flex h-control items-center text-ui font-semibold text-muted">Not in a {colName}</h2>}</div>
      <ol className="grid gap-2">{list.map(card)}</ol>
      <div {...(p ? sort.into(p.id) : {})} className="sortable relative mt-2 rounded-control"><Button data-edits size="sm" look="quiet" onClick={() => store.add(cards, p?.id ?? root.id)}><PlusIcon aria-hidden className="size-4" />Add a {cardName}</Button></div>
    </li>
  );
  return (
    <ol tabIndex={0} aria-label="Outline board" className="flex gap-4 overflow-x-auto pb-8">
      {loose.length > 0 && column(null, loose)}{cols.map((c) => column(c, childrenOf(s, c.id, cards)))}
      <li className="shrink-0"><Button data-edits look="quiet" onClick={() => store.add(columns, root.id)}><PlusIcon aria-hidden className="size-4" />Add a {colName}</Button></li>
    </ol>
  );
}
