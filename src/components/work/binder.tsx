"use client";

import { CaretRightIcon, PlusIcon, FlagIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { useWorld } from "@/components/world/context";
import { childrenOf, treeOf, wordsIn } from "@/lib/work-state";
import { partsIn } from "@/lib/work";
import type { WorkPart } from "@/server/world/work";
import { mayHold, nounOf, useFacts, usePartMenu, useWork } from "./context";
import { PartMenu } from "./part-card";
import { useSort, type Where } from "./sort";

/** Moving any part of the tree, by hand or by key. Shared by the binder and the board. */
export function useTreeSort(list: string, across = false) {
  const { store, s, kind } = useWork(), part = (id: string) => s.parts.find((p) => p.id === id);
  return useSort(list, {
    across,
    accepts: (held, over) => {
      const h = part(held), o = part(over); if (!h || !o || treeOf(s, held).some((p) => p.id === over)) return [];
      const home = o.parentId ? part(o.parentId) : undefined;
      return [...(home && mayHold(kind, home, h.key) ? ["before", "after"] as Where[] : []), ...(mayHold(kind, o, h.key) ? ["inside"] as Where[] : [])];
    },
    drop: (held, over, where) => {
      const o = part(over)!; if (where === "inside") return store.do({ op: "part.move", id: held, parentId: over, index: childrenOf(s, over).filter((p) => p.id !== held).length });
      const beside = childrenOf(s, o.parentId!).filter((p) => p.id !== held);
      store.do({ op: "part.move", id: held, parentId: o.parentId!, index: beside.findIndex((p) => p.id === over) + (where === "after" ? 1 : 0) });
    },
  });
}

/** A piece's parts as a tree: chapters and scenes, seasons and episodes, a site's pages. */
export function Binder({ label, counts = true, onOpen }: { label: string; counts?: boolean; onOpen?: () => void }) {
  const { store, s, root, kind, part, go } = useWork(), { types } = useWorld(), { title } = useFacts(), { keys } = usePartMenu(), sort = useTreeSort("binder"), [shut, setShut] = useState<string[]>([]);
  const kinds = partsIn[`piece:${kind}`] ?? [], nameOf = (key: string) => nounOf(types.find((t) => t.key === key));
  const add = (type: string, parentId: string) => { const id = store.add(type, parentId); setShut((x) => x.filter((i) => i !== parentId)); go({ part: id }); onOpen?.(); };
  /** The nearest place a new part of this kind can go, counting from what's open. */
  const homeFor = (type: string) => { for (let p = s.parts.find((x) => x.id === part); p; p = s.parts.find((x) => x.id === p!.parentId)) if (mayHold(kind, p, type)) return p.id; return root.id; };
  const row = (p: WorkPart, level: number) => {
    const kids = childrenOf(s, p.id, partsIn[p.key ?? ""] ?? []), holds = Boolean(partsIn[p.key ?? ""]), open = !shut.includes(p.id);
    return (
      <li key={p.id}>
        <div {...sort.row(p.id)} onKeyDown={keys(p)} className={cx("sortable group relative flex items-center rounded-control pr-1 transition-colors", part === p.id ? "bg-raised" : "hover:bg-raised", level === 1 && "ml-6", level > 1 && "ml-12")}>
          {holds ? <button type="button" aria-expanded={open} aria-label={`${open ? "Fold" : "Unfold"} ${title(p)}`} onClick={() => setShut((x) => (open ? [...x, p.id] : x.filter((i) => i !== p.id)))} className="grid h-8 w-6 shrink-0 place-items-center rounded-control text-faint hover:text-text max-md:h-touch"><CaretRightIcon aria-hidden className={cx("size-3 transition-transform", open && "rotate-90")} /></button> : <span className="w-6 shrink-0" />}
          <button type="button" aria-current={part === p.id || undefined} onClick={() => { go({ part: p.id }); onOpen?.(); }} className="flex min-h-8 min-w-0 grow items-center gap-2 rounded-control py-1 text-left text-ui-sm max-md:min-h-touch">
            <span className={cx("min-w-0 grow truncate", !p.title && "text-faint", holds && "font-medium", p.canon === "Retired" && "line-through")}>{title(p)}</span>
            {p.flags > 0 && <span data-accent="ember" className="text-accent"><FlagIcon weight="fill" aria-label="Flagged" className="size-3" /></span>}
            {counts && <span className="shrink-0 text-ui-xs tabular-nums text-faint">{wordsIn(s, p.id).toLocaleString()}</span>}
          </button>
          <PartMenu part={p} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100" />
        </div>
        {holds && open && <ol>{kids.map((k) => row(k, level + 1))}{!kids.length && <li {...sort.into(p.id)} className="sortable relative ml-12 rounded-control py-1 text-ui-xs text-faint"><button type="button" onClick={() => add(partsIn[p.key!][0], p.id)} className="rounded-control transition-colors hover:text-text">Add a {nameOf(partsIn[p.key!][0])}</button></li>}</ol>}
        {level === 0 && <span aria-hidden className="block h-1" />}
      </li>
    );
  };
  const top = childrenOf(s, root.id, kinds), icon = types.find((t) => t.key === kinds[0])?.icon ?? "book";
  return (
    <nav aria-label={label} className="grid content-start gap-2">
      {top.length ? <ol>{top.map((p) => row(p, 0))}</ol> : <p className="flex items-center gap-2 px-2 text-ui-sm text-muted"><Icon name={icon} />Nothing here yet.</p>}
      <div className="flex flex-wrap gap-1">{kinds.map((k) => <Button data-edits key={k} size="sm" look="quiet" onClick={() => add(k, homeFor(k))}><PlusIcon aria-hidden className="size-4" />{nameOf(k).replace(/^./, (c) => c.toUpperCase())}</Button>)}</div>
    </nav>
  );
}
