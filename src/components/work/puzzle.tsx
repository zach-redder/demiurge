"use client";

import { EyeIcon, EyeSlashIcon, WarningIcon } from "@phosphor-icons/react/dist/ssr";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { solveOrder } from "@/lib/craft";
import { useFacts, useWork } from "./context";
import { useList } from "./parts";

/** Clues from the first a solver can reach to the last, with a line for each thing one unlocks. */
export function SolveOrder() {
  const { go, s } = useWork(), { title, linked, text } = useFacts(), { list } = useList("clue"), [bare, setBare] = useState(false), [near, setNear] = useState<string | null>(null), box = useRef<HTMLDivElement>(null), [lines, setLines] = useState<{ key: string; from: string; to: string; d: string }[]>([]);
  const plan = solveOrder(list.map((c) => ({ id: c.id, unlocks: linked(c, "unlocks") }))), wires = plan.edges.map((e) => `${e.from}>${e.to}`).join();
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const draw = () => { const o = el.getBoundingClientRect(), at = (id: string) => el.querySelector(`[data-clue="${id}"]`)?.getBoundingClientRect();
      setLines(wires.split(",").filter(Boolean).flatMap((key) => { const [from, to] = key.split(">"), a = at(from), b = at(to); if (!a || !b) return []; const x1 = a.right - o.left, y1 = a.top + a.height / 2 - o.top, x2 = b.left - o.left, y2 = b.top + b.height / 2 - o.top, m = Math.max(12, Math.abs(x2 - x1) / 2); return [{ key, from, to, d: `M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}` }]; })); };
    const watch = new ResizeObserver(draw); watch.observe(el); return () => watch.disconnect();
  }, [wires, bare, list.length]);
  if (!list.length) return <p className="text-ui-sm text-muted">Add clues first, and say what each one unlocks. The order a solver meets them appears here.</p>;
  const nameOf = (id: string) => s.parts.find((p) => p.id === id)?.title || s.pages.find((p) => p.id === id)?.title || "Untitled";
  const card = (id: string) => { const c = list.find((x) => x.id === id)!, where = linked(c, "hidden_in").map(nameOf), end = linked(c, "reveal").map(nameOf); return (
    <button key={id} type="button" data-clue={id} onClick={() => go({ view: "clues", part: id })} onPointerEnter={() => setNear(id)} onPointerLeave={() => setNear(null)} onFocus={() => setNear(id)} onBlur={() => setNear(null)} className="relative grid w-full gap-1 rounded-card border bg-panel p-3 text-left text-ui-sm shadow-lit transition-colors hover:border-brass">
      <span className="font-medium">{title(c)}</span>{where.length > 0 && <span className="text-ui-xs text-muted">Hidden in {where.join(", ")}{text(c, "spot") && `: ${text(c, "spot")}`}</span>}{bare && text(c, "solution") && <span className="text-ui-xs text-brass">{text(c, "solution")}</span>}{end.length > 0 && <span className="text-ui-xs text-ember">Leads to {bare ? end.join(", ") : "a secret"}</span>}
    </button>); };
  return (
    <div className="grid gap-6">
      <div><Button size="sm" aria-pressed={bare} onClick={() => setBare(!bare)}>{bare ? <EyeSlashIcon aria-hidden className="size-4" /> : <EyeIcon aria-hidden className="size-4" />}{bare ? "Hide the solutions" : "Show the solutions"}</Button></div>
      {plan.steps.length > 0 && <div tabIndex={0} role="region" aria-label="Solve order" className="overflow-x-auto pb-4"><div ref={box} className="relative w-max">
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">{lines.map((l) => <path key={l.key} d={l.d} className="solve-line" data-on={near === l.from || near === l.to} />)}</svg>
        <ol className="flex items-stretch gap-12">{plan.steps.map((ids, i) => <li key={i} className="grid w-menu shrink-0 content-center gap-4"><span className="text-ui-xs text-faint">{i ? `Step ${i + 1}` : "Open from the start"}</span>{ids.map(card)}</li>)}</ol>
      </div></div>}
      {plan.stuck.length > 0 && <section data-accent="ember" className={cx("rounded-card border border-accent-line bg-accent-soft p-4")}><h2 className="mb-1 flex items-center gap-2 font-medium"><WarningIcon aria-hidden className="size-icon text-accent" />Nobody can reach these</h2><p className="mb-3 text-ui-sm text-muted">They unlock each other in a circle, so there’s no way in.</p><div className="grid gap-3 @palette:grid-cols-3">{plan.stuck.map(card)}</div></section>}
    </div>
  );
}
