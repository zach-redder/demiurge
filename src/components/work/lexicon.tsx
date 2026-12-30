"use client";

import { FlagIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useDeferredValue, useRef, useState } from "react";
import { QuietText } from "@/components/entry/quiet";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, SearchInput, Textarea } from "@/components/ui/inputs";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { EntryLink } from "@/components/world/entry-link";
import { inOrder, letterOf, matches, readList, type Listed } from "@/lib/lexicon";
import type { WorkPart } from "@/server/world/work";
import { useFacts, useWork } from "./context";
import { PartFacts, PartMenu, PartTitle } from "./part-card";
import { PartNotice } from "./part-text";
import { useList } from "./parts";

type Kind = "word" | "phrase";
const says = {
  word: { one: "word", many: "words", first: "Word", empty: "Add words one by one, or paste a whole list. Each one can be linked in your writing with [[, and shows its meaning when you point at it.", example: "skell = ice that is safe to walk on\nvash /VAHSH/ (n.) = ash kept for relighting a fire" },
  phrase: { one: "phrase", many: "phrases", first: "Phrase", empty: "Greetings, oaths, things said at doors. Give each one its meaning and when it’s said.", example: "Vash na tunnock = Good night" },
} as const;
const STEP = 200, ANY = "any", NONE = "none";

/** A dictionary, or a phrasebook: read it as one, and open any line to change it. */
export function Lexicon({ kind }: { kind: Kind }) {
  const { store, s, root, part, go } = useWork(), { text, linked, field } = useFacts(), { list, look } = useList(kind), t = says[kind], speeches = look?.fields.find((f) => f.key === "speech")?.options.choices ?? [];
  const [typed, setTyped] = useState(""), q = useDeferredValue(typed), [speech, setSpeech] = useState(ANY), [sort, setSort] = useState<string>(kind === "word" ? "word" : "own"), [shown, setShown] = useState(STEP), [pasting, setPasting] = useState(false);
  const pages = new Map(s.pages.map((p) => [p.id, p])), facts = (p: WorkPart) => (kind === "word" ? [text(p, "sound"), text(p, "speech"), text(p, "notes")] : [text(p, "sound"), text(p, "literal"), text(p, "used")]);

  // The order is settled when something is added, searched or sorted, so a line never jumps away while its name is being typed.
  const scope = [q, speech, sort, ...list.map((p) => p.id)].join("\n"), settle = () => {
    const found = list.filter((p) => (speech === ANY || (text(p, "speech") || NONE) === speech) && (!q.trim() || matches(q, p.title, p.summary, ...facts(p))));
    return (sort === "own" ? found : sort === "new" ? found.toReversed() : inOrder(found, (p) => (sort === "meaning" ? p.summary : sort === "speech" ? text(p, "speech") : p.title))).map((p) => p.id);
  };
  const [kept, setKept] = useState(() => ({ scope, ids: settle() })); if (kept.scope !== scope) setKept({ scope, ids: settle() });
  const byId = new Map(list.map((p) => [p.id, p])), rows = kept.ids.flatMap((id) => byId.get(id) ?? []), open = part !== null && byId.has(part) ? part : null, reach = Math.max(shown, open ? kept.ids.indexOf(open) + 1 : 0), lettered = sort === "word" && kind === "word" && !q.trim();

  return (
    <div className="mx-auto grid max-w-measure grid-cols-1 gap-6">
      <div className="grid gap-3">
        {list.length > 0 && <div className="flex flex-wrap items-center gap-2">
          <div className="w-full min-w-0 grow @palette:w-auto"><SearchInput aria-label={`Search the ${t.many}`} placeholder={`Search ${list.length} ${list.length === 1 ? t.one : t.many} and what they mean`} value={typed} onChange={(e) => { setTyped(e.target.value); setShown(STEP); }} /></div>
          {kind === "word" && speeches.length > 0 && <div className="w-lane"><Select aria-label="Part of speech" value={speech} onValueChange={(v) => { setSpeech(v); setShown(STEP); }} options={[{ value: ANY, label: "Every kind" }, ...speeches.map((c) => ({ value: c, label: c })), { value: NONE, label: "Not said yet" }]} /></div>}
          <div className="w-lane"><Select aria-label="Sort by" value={sort} onValueChange={setSort} options={[{ value: "word", label: "A to Z" }, { value: "meaning", label: "By meaning" }, ...(kind === "word" ? [{ value: "speech", label: "By kind" }] : []), { value: "own", label: "In your order" }, { value: "new", label: "Newest first" }]} /></div>
        </div>}
        <QuickAdd kind={kind} onPaste={() => setPasting(true)} />
      </div>
      {!list.length ? <EmptyState icon={look?.icon ?? "quotes"} title={`No ${t.many} yet`}>{t.empty}</EmptyState> : !rows.length ? <p role="status" className="text-ui-sm text-muted">Nothing here matches that.</p> : (
        <>
          <p role="status" className="sr-only">{rows.length} {rows.length === 1 ? t.one : t.many}</p>
          <ol aria-label={look?.plural || t.many} className="grid grid-cols-1">{rows.slice(0, reach).map((p, i) => {
            const letter = lettered ? letterOf(p.title) : null, starts = letter !== null && (i === 0 || letterOf(rows[i - 1].title) !== letter), [sound, a, b] = facts(p), roots = kind === "word" ? linked(p, "root").flatMap((id) => pages.get(id) ?? []) : [];
            return (
              <li key={p.id} className="min-w-0">
                {starts && <h2 className="mt-4 border-b pb-1 font-display text-section font-semibold text-brass">{letter}</h2>}
                {p.id === open ? (
                  <div className="my-2 grid grid-cols-1 gap-3 rounded-card border bg-panel p-4 shadow-lit">
                    <PartNotice id={p.id} />
                    <div className="flex items-start gap-2"><div className="min-w-0 grow"><PartTitle part={p} /></div><PartMenu part={p} /><Button size="sm" onClick={() => go({ part: null })}>Done</Button></div>
                    <QuietText aria-label="What it means" placeholder="What it means" maxLength={4000} value={p.summary} onChange={(e) => store.save(p.id, { summary: e.target.value })} className="font-reading text-prose" />
                    <PartFacts part={p} />
                  </div>
                ) : (
                  <div className="group flex items-start gap-2 border-b py-3">
                    <div className="min-w-0 grow">
                      <p className="flex flex-wrap items-baseline gap-x-3"><button type="button" onClick={() => go({ part: p.id })} aria-label={`Change ${p.title || "this untitled line"}`} className="rounded-control text-left font-reading text-prose font-semibold transition-colors hover:text-brass max-md:min-h-touch">{p.title || `Untitled ${t.one}`}</button>
                        {sound && <span className="text-ui-sm text-muted">/{sound}/</span>}{kind === "word" && a && <span className="font-reading text-ui-sm italic text-muted">{a.toLowerCase()}</span>}{p.flags > 0 && <span data-accent="ember" className="text-accent"><FlagIcon weight="fill" aria-label="Flagged" className="size-3" /></span>}</p>
                      <p className={p.summary ? "font-reading text-prose" : "text-ui-sm text-faint"}>{p.summary || "No meaning yet"}</p>
                      {kind === "phrase" && a && <p className="text-ui-sm text-muted">Word for word: {a}</p>}
                      {b && <p className="text-ui-sm text-muted">{b}</p>}
                      {roots.length > 0 && <p className="mt-1 flex flex-wrap items-center gap-x-3 text-ui-sm text-muted">{field(p, "root")?.label ?? "Root"}{roots.map((r) => <EntryLink key={r.id} entry={r} />)}</p>}
                    </div>
                    <PartMenu part={p} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100" />
                  </div>
                )}
              </li>
            );
          })}</ol>
          {rows.length > reach && <Button className="justify-self-start" onClick={() => setShown(reach + STEP)}>Show {Math.min(STEP, rows.length - reach)} more</Button>}
        </>
      )}
      {pasting && <Paste kind={kind} speeches={speeches} have={list} parentId={root.id} onClose={() => setPasting(false)} />}
    </div>
  );
}

/** A word and its meaning, then Enter, then the next. */
function QuickAdd({ kind, onPaste }: { kind: Kind; onPaste: () => void }) {
  const { store, root } = useWork(), t = says[kind], [title, setTitle] = useState(""), [summary, setSummary] = useState(""), first = useRef<HTMLInputElement>(null);
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) { first.current?.focus(); return; } store.do({ op: "parts.add", parentId: root.id, type: kind, items: [{ id: crypto.randomUUID(), title: title.trim(), summary: summary.trim() }] }); setTitle(""); setSummary(""); first.current?.focus(); }}>
      <Input ref={first} aria-label={`New ${t.one}`} placeholder={t.first} maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} className="@palette:w-menu" />
      <Input aria-label="Its meaning" placeholder="Meaning" maxLength={4000} value={summary} onChange={(e) => setSummary(e.target.value)} className="min-w-0 grow @palette:w-auto" />
      <Button data-edits type="submit"><PlusIcon aria-hidden className="size-4" />Add</Button><Button look="quiet" onClick={onPaste}>Paste a list</Button>
    </form>
  );
}

function Paste({ kind, speeches, have, parentId, onClose }: { kind: Kind; speeches: string[]; have: WorkPart[]; parentId: string; onClose: () => void }) {
  const { store } = useWork(), toast = useToast(), { look } = useList(kind), t = says[kind], [text, setText] = useState(""), [skip, setSkip] = useState(true), late = useDeferredValue(text);
  const read = readList(late, kind, speeches), names = new Set(have.map((p) => p.title.toLowerCase())), known = read.filter((r) => names.has(r.title.toLowerCase())).length, take = skip ? read.filter((r) => !names.has(r.title.toLowerCase())) : read;
  const add = () => {
    const field = (k: string) => look?.fields.find((f) => f.key === k)?.id, items = take.map((r: Listed) => ({ id: crypto.randomUUID(), title: r.title, summary: r.summary, fields: Object.fromEntries(Object.entries(r.facts).flatMap(([k, v]) => { const id = field(k); return id ? [[id, v]] : []; })) }));
    for (let i = 0; i < items.length; i += STEP) store.do({ op: "parts.add", parentId, type: kind, items: items.slice(i, i + STEP) });
    toast({ title: `${items.length} ${items.length === 1 ? t.one : t.many} added`, action: { label: "Undo", onClick: () => store.do(...items.map((i) => ({ op: "part.remove" as const, id: i.id }))) } });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Paste a list" footer={<><DialogClose asChild><Button look="quiet">Cancel</Button></DialogClose><Button look="primary" disabled={!take.length || late !== text} onClick={add}>{take.length ? `Add ${take.length} ${take.length === 1 ? t.one : t.many}` : `Add ${t.many}`}</Button></>}>
      <div className="grid grid-cols-1 gap-4">
        <Field label={`One ${t.one} on each line`} help="Put = or a dash before the meaning, or copy columns from a spreadsheet.">{(c) => <Textarea {...c} rows={8} placeholder={t.example} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        {known > 0 && <Checkbox label={`Leave out ${known} already here`} checked={skip} onCheckedChange={(v) => setSkip(v === true)} />}
        {take.length > 0 && <div><h3 className="mb-2 text-ui-sm font-medium text-muted">How it was read</h3><ul className="grid gap-1 text-ui-sm">{take.slice(0, 5).map((r, i) => <li key={i} className="min-w-0"><b className="font-medium">{r.title}</b>{r.facts.sound && <span className="text-muted"> /{r.facts.sound}/</span>}{r.facts.speech && <span className="italic text-muted"> {r.facts.speech.toLowerCase()}</span>} <span className="text-muted">{r.summary || "no meaning"}</span></li>)}</ul>{take.length > 5 && <p className="mt-2 text-ui-xs text-faint">And {take.length - 5} more.</p>}</div>}
      </div>
    </Dialog>
  );
}
