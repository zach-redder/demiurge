"use client";

import { useState } from "react";
import { cx, type Accent } from "@/components/ui/cx";
import { Input } from "@/components/ui/inputs";
import { Picture } from "@/components/ui/picture";
import { Select } from "@/components/ui/pickers";
import { spread } from "@/lib/craft";
import { cardFrames, type CardFrame } from "@/lib/work";
import type { WorkPart } from "@/server/world/work";
import { useFacts, useWork } from "./context";
import { Parts, PartTable, useList } from "./parts";

const rarity: Accent[] = ["faint", "pale", "violet", "brass", "ember"];
/** A finished card, from the facts of its page. */
export function CardFace({ card, frame }: { card: WorkPart; frame: CardFrame }) {
  const { text, field, linked, title } = useFacts(), { s } = useWork(), rare = text(card, "rarity"), step = (field(card, "rarity")?.options.choices ?? []).indexOf(rare), accent = rarity[Math.max(0, Math.min(step, rarity.length - 1))];
  const words = linked(card, "keywords").flatMap((id) => s.parts.find((p) => p.id === id)?.title ?? s.pages.find((p) => p.id === id)?.title ?? []), art = card.imageId ? <Picture id={card.imageId} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 grid place-items-center bg-raised text-ui-xs text-faint">No art yet</div>;
  return (
    <article data-accent={accent} aria-label={`Card: ${title(card)}`} className={`card-face card-${frame}`}>
      <div className="card-art">{art}</div>
      <header className="card-head"><h2>{title(card)}</h2>{text(card, "cost") && <span className="card-cost" aria-label={`Cost ${text(card, "cost")}`}>{text(card, "cost")}</span>}</header>
      <p className="card-kind"><span>{text(card, "kind") || " "}</span>{rare && <span>{rare}</span>}</p>
      <div className="card-text">{words.length > 0 && <p className="font-semibold">{words.join(", ")}</p>}{text(card, "rules") && <p className="whitespace-pre-line">{text(card, "rules")}</p>}{text(card, "flavor") && <p className="card-flavor">{text(card, "flavor")}</p>}</div>
      <footer className="card-foot"><span>{text(card, "number")}</span></footer>
    </article>
  );
}
export function CardDesigner() {
  const { store, root } = useWork(), { text } = useFacts(), frame = root.work.frame ?? "engraved";
  return (
    <Parts type="card" picture summary={null} empty="A card is a name, a cost, rules and a picture. The preview updates as you type, and the set list and balance count it at once."
      rowNote={(p) => [text(p, "cost"), text(p, "kind"), text(p, "rarity")].filter(Boolean).join(", ")}
      above={(p) => <div className="mb-8 grid justify-items-center gap-6"><CardFace card={p} frame={frame} /><label className="flex items-center gap-3 text-ui-sm text-muted">Frame for the whole set<span className="w-lane"><Select aria-label="Frame" value={frame} onValueChange={(v) => store.save(root.id, { work: { frame: v as CardFrame } })} options={Object.entries(cardFrames).map(([value, label]) => ({ value, label }))} /></span></label></div>} />
  );
}
export function SetList() {
  const { root, go } = useWork(), { list } = useList("card"), [faces, setFaces] = useState(false), frame = root.work.frame ?? "engraved";
  const toggle = list.length > 0 && <div className="w-menu"><Select aria-label="Show the set as" value={faces ? "cards" : "rows"} onValueChange={(v) => setFaces(v === "cards")} options={[{ value: "rows", label: "A list to edit" }, { value: "cards", label: "Cards" }]} /></div>;
  if (faces) return <div className="grid gap-6">{toggle}<ul className="flex flex-wrap gap-6">{list.map((c) => <li key={c.id}><button type="button" onClick={() => go({ view: "designer", part: c.id })} className="rounded-card text-left outline-offset-4"><CardFace card={c} frame={frame} /></button></li>)}</ul></div>;
  return <PartTable type="card" open="designer" order={toggle} columns={["number", "cost", "kind", "rarity", "copies"]} empty="Every card in the set, in one list you can sort and edit." />;
}
function Bars({ title, rows }: { title: string; rows: { value: string; count: number }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="rounded-card border bg-panel p-4 shadow-lit"><h2 className="mb-3 text-ui-sm font-medium">{title}</h2>
      <dl className="grid gap-2">{rows.map((r) => <div key={r.value} className="grid grid-cols-4 items-center gap-3 text-ui-sm"><dt className={cx("truncate", !r.value && "text-faint")}>{r.value || "Not set"}</dt><dd className="col-span-3 flex items-center gap-2"><span className="h-3 rounded-r-control bg-pale" style={{ width: `${(r.count / top) * 80}%` }} /><span className="tabular-nums text-muted">{r.count}</span></dd></div>)}</dl>
    </section>
  );
}
/** How the set is spread, counting copies, with a place for notes on each card. */
export function Balance() {
  const { text, number, value, title, set } = useFacts(), { list } = useList("card"), [find, setFind] = useState(""), count = (key: string) => spread(list.map((c) => ({ value: text(c, key).trim(), copies: value(c, "copies") === undefined || value(c, "copies") === null ? 1 : number(c, "copies") })));
  if (!list.length) return <p className="text-ui-sm text-muted">Add cards first. This page counts them by cost, kind and rarity.</p>;
  const shown = list.filter((c) => title(c).toLowerCase().includes(find.toLowerCase()));
  return (
    <div className="grid gap-8"><div className="grid items-start gap-4 @split:grid-cols-3"><Bars title="By cost" rows={count("cost")} /><Bars title="By kind" rows={count("kind")} /><Bars title="By rarity" rows={count("rarity")} /></div>
      <section aria-labelledby="notes"><div className="mb-3 flex flex-wrap items-center justify-between gap-4"><h2 id="notes" className="font-display text-section font-semibold">Balance notes</h2><div className="w-menu"><Input aria-label="Find a card" placeholder="Find a card" value={find} onChange={(e) => setFind(e.target.value)} /></div></div>
        <ul>{shown.map((c) => <li key={c.id} className="grid gap-x-6 border-b py-2 text-ui-sm @palette:grid-cols-4"><span className="font-medium">{title(c)}</span><textarea rows={1} aria-label={`Balance notes for ${title(c)}`} placeholder="Too strong with, too slow against" maxLength={4000} value={text(c, "balance")} onChange={(e) => set(c, "balance", e.target.value)} className="field-sizing-content -mx-2 block w-full resize-none rounded-control border border-transparent bg-transparent px-2 text-muted placeholder:text-faint hover:border-line focus:border-control @palette:col-span-3" /></li>)}</ul></section>
    </div>
  );
}
