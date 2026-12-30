"use client";

import { CrownSimpleIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { HoverPreview, Menu } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { BriefPreview, EntryLink } from "@/components/world/entry-link";
import { PagePicker } from "@/components/world/page-picker";
import { ageAt, formatDate, formatTimes, startOf, type FullCalendar } from "@/lib/calendar";
import { familyTree } from "@/lib/family";
import { lifeAt, reign, tieAt, yearsOf } from "@/lib/people";
import { linkPages } from "@/server/actions/entries";
import type { PeopleView, PersonBrief } from "@/server/world/people";
import { YearBar } from "./year-bar";

const CARD = 184, WIDE = 208, TALL = 72, ROW = 152, PAD = 16;
type Adding = { kind: "parent" | "child" | "partner"; to: { id: string; title: string } };
const questions = { parent: "Parent of", child: "Child of", partner: "Partner of" };

function plan(c: FullCalendar, view: PeopleView) {
  const people = new Map(view.people.map((p) => [p.id, p])), born = (x: string) => startOf(c, people.get(x)?.times.from) ?? Infinity, ids = [...view.tree].sort((a, b) => (born(a) === born(b) ? 0 : born(a) - born(b)));
  const tree = familyTree(ids, view.family.map((t) => ({ kind: t.key === "parent_of" ? "parent" : "partner", a: t.a, b: t.b })));
  return { people, ids, tree, spot: new Map(tree.people.map((p) => [p.id, { x: PAD + p.x * WIDE, y: PAD + p.row * ROW }])), led: reign(c, view.led), years: yearsOf(c, ids.flatMap((x) => people.get(x) ?? []), [...view.led, ...view.family]) };
}

/** Parents above, children below, couples side by side, as things stood in any year. */
export function FamilyTree({ id, title, view }: { id: string; title: string; view: PeopleView }) {
  const { calendar: c, relations, key } = useWorld(), toast = useToast(), [at, setAt] = useState<number | null>(null), [adding, setAdding] = useState<Adding | null>(null), box = useRef<HTMLDivElement>(null);
  const { people, ids, tree, spot, led, years } = useMemo(() => plan(c, view), [c, view]);
  const life = (x: string) => lifeAt(c, people.get(x), at), couples = new Map(view.family.filter((t) => t.key === "married_to").map((t) => [[t.a, t.b].sort().join("+"), t])), width = PAD * 2 + Math.max(1, tree.width) * WIDE - (WIDE - CARD), height = PAD * 2 + tree.rows * ROW - (ROW - TALL);
  const holds = new Set(at === null ? [] : led.filter((t) => tieAt(c, t, at) === "on" && life(t.a) === "alive").map((t) => t.a)), heirs = new Set(view.heirs.filter((t) => tieAt(c, t, at) === "on").map((t) => t.a)), everLed = new Set(led.map((t) => t.a));

  // Large families don't fit, so start with whoever the page is about.
  const self = spot.get(id), start = self?.x;
  useEffect(() => { const el = box.current; if (el && start !== undefined) el.scrollLeft = start + CARD / 2 - el.clientWidth / 2; }, [start]);

  const relation = (k: string) => relations.find((r) => r.key === k)?.id, link = (sourceId: string, targetId: string, k: string) => linkPages({ sourceId, targetId, relationTypeId: relation(k)!, note: "", backwards: false });
  const add = async ({ kind, to }: Adding, p: { id: string; title: string }) => {
    try {
      if (kind === "partner") await link(to.id, p.id, "married_to"); else if (kind === "parent") await link(p.id, to.id, "parent_of"); else await link(to.id, p.id, "parent_of");
      const mates = view.family.filter((t) => t.key === "married_to" && (t.a === to.id || t.b === to.id)).map((t) => people.get(t.a === to.id ? t.b : t.a)), mate = mates.length === 1 ? mates[0] : undefined, failed = () => toast({ title: "That wasn’t saved", description: "Try again.", error: true });
      toast({ title: `${p.title} was added`, ...(kind === "child" && mate ? { action: { label: `Also ${mate.title}’s child`, onClick: () => void link(mate.id, p.id, "parent_of").catch(failed) } } : {}) });
    } catch { toast({ title: "That wasn’t saved", description: "Try again.", error: true }); }
  };
  const dated = (p: PersonBrief) => { const from = formatDate(c, p.times.from, true), to = formatDate(c, p.times.to, true), age = at !== null && life(p.id) === "alive" ? ageAt(c, p.times.from, at) : null; return age !== null ? `Age ${age}` : from && to ? `${from} to ${to}` : from ? `Born ${from}` : to ? `Died ${to}` : ""; };
  const menu = (p: { id: string; title: string }) => (["parent", "child", "partner"] as const).map((kind) => ({ label: `Add a ${kind}`, onSelect: () => setAdding({ kind, to: p }) }));

  /** Bars between a couple and their children. Families in the same row get different heights, so their lines can be told apart. */
  const lanes = new Map<number, number>(), lines = tree.unions.map((u) => {
    const lane = lanes.get(u.row) ?? 0; if (u.children.length) lanes.set(u.row, lane + 1);
    const parents = u.parents.map((x) => spot.get(x)!), there = u.parents.filter((x) => life(x) !== "unborn"), children = u.children.filter((x) => life(x) !== "unborn").map((x) => spot.get(x)!), tie = couples.get([...u.parents].sort().join("+")), state = tie ? tieAt(c, tie, at) : "on";
    const mid = parents.reduce((n, p) => n + p.x + CARD / 2, 0) / parents.length, level = parents.every((p) => p.y === parents[0].y), from = level && parents.length > 1 ? parents[0].y + TALL / 2 : Math.max(...parents.map((p) => p.y)) + TALL, bus = Math.max(...parents.map((p) => p.y)) + TALL + 24 + (lane % 4) * 10;
    const xs = [mid, ...children.map((p) => p.x + CARD / 2)];
    return { id: u.id, over: state === "over" && Boolean(tie), couple: parents.length > 1 && there.length === parents.length && (state !== "ahead" || children.length > 0) ? (level ? `M${parents[0].x + CARD / 2} ${from}H${parents.at(-1)!.x + CARD / 2}` : parents.map((p) => `M${p.x + CARD / 2} ${p.y + TALL}V${bus}H${mid}`).join("")) : "", down: children.length && there.length ? `M${mid} ${Math.min(from, bus)}V${bus}M${Math.min(...xs)} ${bus}H${Math.max(...xs)}${children.map((p) => `M${p.x + CARD / 2} ${bus}V${p.y}`).join("")}` : "" };
  });

  return (
    <section aria-labelledby="family">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="family" className="font-display text-section font-semibold">Family tree</h2>
        {ids.length > 0 && <YearBar years={years} at={at} setAt={setAt} />}
      </div>
      {ids.length ? (
        <div ref={box} tabIndex={0} role="group" aria-label={`Family tree of ${title || "this page"}`} className="relative max-h-graph overflow-auto rounded-card border bg-panel shadow-lit">
          <div className="relative" style={{ width: `${width}px`, height: `${height}px` }}>
            <svg aria-hidden width={width} height={height} className="absolute inset-0 fill-none stroke-control">{lines.map((l) => <g key={l.id}>{l.couple && <path d={l.couple} strokeWidth={2} strokeDasharray={l.over ? "3 5" : undefined} className="stroke-brass" />}{l.down && <path d={l.down} />}</g>)}</svg>
            <ul>{ids.map((x) => {
              const p = people.get(x), s = spot.get(x)!, state = life(x); if (!p || state === "unborn") return null;
              return (
                <li key={x} data-life={state} style={{ left: `${s.x}px`, top: `${s.y}px`, width: `${CARD}px`, height: `${TALL}px` }} className={cx("group absolute flex items-center gap-2 rounded-card border bg-overlay p-2 shadow-lit transition-colors duration-200", x === id && "border-brass", state === "dead" && "border-dashed")}>
                  {p.imageId && <Picture id={p.imageId} alt="" className={cx("size-control shrink-0 rounded-control object-cover", state === "dead" && "opacity-60")} />}
                  <div className="min-w-0 grow">
                    <HoverPreview preview={<BriefPreview entry={p} />}><Link href={`/e/${x}`} aria-current={x === id ? "page" : undefined} className={cx("flex items-center gap-1 text-ui-sm font-medium transition-colors hover:text-brass", state === "dead" && "text-muted")}><span className="truncate">{p.title || "Untitled"}</span>{(at === null ? everLed : holds).has(x) && <CrownSimpleIcon weight={holds.has(x) ? "fill" : "regular"} aria-label={at === null ? `Led ${title}` : `Leads ${title}`} className="size-4 shrink-0 text-brass" />}</Link></HoverPreview>
                    <p className="truncate text-ui-xs text-muted">{heirs.has(x) && state === "alive" ? `Heir${dated(p) ? `, ${dated(p).toLowerCase()}` : ""}` : state === "dead" && at !== null ? `Died ${formatDate(c, p.times.to, true)}` : dated(p)}</p>
                  </div>
                  <Menu align="end" trigger={<button data-edits type="button" aria-label={`Add family of ${p.title}`} className="grid size-6 shrink-0 place-items-center rounded-control text-faint transition-colors hover:text-brass max-md:size-touch"><PlusIcon aria-hidden className="size-4" /></button>} list={menu({ id: x, title: p.title })} />
                </li>
              );
            })}</ul>
          </div>
        </div>
      ) : view.kind === "character" ? (
        <div className="flex flex-wrap items-center gap-3"><p className="text-ui-sm text-muted">No parents, partners or children yet.</p><Menu trigger={<button data-edits type="button" className="inline-flex items-center gap-1 text-ui-sm text-brass underline underline-offset-4 max-md:min-h-touch">Add family</button>} list={menu({ id, title: title || "this person" })} /></div>
      ) : <p className="text-ui-sm text-muted">Choose who leads this family in its facts, or link its members here, and everyone related to them appears.</p>}

      {led.length > 0 && <div className="mt-6"><h3 className="mb-3 text-ui-sm font-medium text-muted">Who led, and when</h3><ol className="grid gap-2 text-ui-sm">{led.map((t) => { const p = people.get(t.a); return p && <li key={t.id} aria-current={holds.has(t.a) ? "true" : undefined} className={cx("flex flex-wrap items-baseline gap-x-3", at !== null && !holds.has(t.a) && "opacity-60")}><EntryLink entry={p} /><span className="text-ui-xs text-muted">{formatTimes(c, { from: t.starts ?? undefined, to: t.ends ?? undefined }) || "No dates yet"}</span>{t.note && <span className="text-ui-xs text-muted">{t.note}</span>}</li>; })}</ol></div>}
      {view.heirs.length > 0 && <div className="mt-6"><h3 className="mb-3 text-ui-sm font-medium text-muted">Heirs</h3><ul className="grid gap-2 text-ui-sm">{view.heirs.map((t) => { const p = people.get(t.a); return p && <li key={t.id} className="flex flex-wrap items-baseline gap-x-3"><EntryLink entry={p} />{t.note && <span className="text-ui-xs text-muted">{t.note}</span>}</li>; })}</ul></div>}
      {adding && <PagePicker open onOpenChange={(o) => { if (!o) setAdding(null); }} title={`${questions[adding.kind]} ${adding.to.title}`} filters={{ type: key("character") ? [key("character")!.id] : [] }} createAs={key("character") ? [key("character")!.id] : undefined} exclude={[adding.to.id]} onPick={(p) => void add(adding, p)} />}
    </section>
  );
}
