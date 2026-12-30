"use client";

import { ArrowClockwiseIcon, CopyIcon, SparkleIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAssistant } from "@/components/assistant/context";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, RadioGroup, Textarea } from "@/components/ui/inputs";
import { Tooltip } from "@/components/ui/overlays";
import { Combobox, Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { call, messageOf } from "@/lib/api";
import { fromWords, likeThese, type NameIdea, type Rooted } from "@/lib/names";
import { titleFace } from "@/lib/title-face";
import { standsAlone } from "@/lib/work";
import { createPage } from "@/server/actions/entries";
import { useWorld } from "./context";
import { TokenInput } from "./token-input";

type Material = { like: string[]; taken: string[]; words: Rooted[] };
const LIKE = "demiurge-name-samples", NONE = "none";
const samples = () => { try { const v = JSON.parse(localStorage.getItem(LIKE) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
export const readNames = (typeIds: string[], language?: string | null, signal?: AbortSignal) => call<Material>(`/api/names?${new URLSearchParams([...typeIds.map((t) => ["type", t]), ...(language ? [["language", language]] : [])])}`, { signal });

/** New names in the manner of old ones. All of it happens here, for nothing; Claude only joins in when asked. */
export function NamesTool({ languages, start }: { languages: { id: string; title: string }[]; start: { type: string | null; language: string | null } }) {
  const { types, typeOf, lookOf } = useWorld(), router = useRouter(), toast = useToast(), { desk, s } = useAssistant();
  const named = types.filter((t) => standsAlone(t) && !["inbox", "asset", "brainstorm", "research"].includes(t.key ?? "")), [typeId, setType] = useState(() => named.find((t) => t.id === start.type || t.key === start.type)?.id ?? named.find((t) => t.key === "character")?.id ?? named[0]?.id ?? "");
  const [language, setLanguage] = useState(() => languages.find((l) => l.id === start.language)?.id ?? NONE), [way, setWay] = useState<"sound" | "words">(start.language ? "words" : "sound"), [own, setOwn] = useState<string[]>([]), [first, setFirst] = useState(""), [about, setAbout] = useState(""), [seed, setSeed] = useState(1);
  const [got, setGot] = useState<(Material & { for: string }) | null>(null), [asked, setAsked] = useState<(NameIdea & { why: string })[] | null>(null), [busy, setBusy] = useState<string | null>(null), key = `${typeId} ${language}`;
  useEffect(() => { queueMicrotask(() => { setOwn(samples()); setSeed(Math.floor(Math.random() * 1e6)); }); }, []);
  useEffect(() => { if (!typeId) return; const stop = new AbortController(); readNames([typeId], language === NONE ? null : language, stop.signal).then((m) => setGot({ ...m, for: key }), (e) => { if (!stop.signal.aborted) toast({ title: "The names didn’t load", description: messageOf(e), error: true }); }); return () => stop.abort(); }, [typeId, language, key, toast]);
  const keepOwn = (v: string[]) => { setOwn(v); try { localStorage.setItem(LIKE, JSON.stringify(v)); } catch { /* Kept for this visit only */ } };
  const m = got?.for === key ? got : null, words = way === "words" && language !== NONE, like = useMemo(() => [...(m?.like ?? []), ...own], [m, own]);
  // A language's words are a sound to learn from, too.
  const list = useMemo(() => (!m ? null : words ? fromWords(m.words, { count: 18, seed, about, start: first, taken: m.taken }) : likeThese([...like, ...(language === NONE ? [] : m.words.map((w) => w.title))], { count: 18, seed, start: first, taken: m.taken })), [m, words, like, language, seed, about, first]);
  const type = typeOf(typeId), look = lookOf({ typeId }), sources = words ? m?.words.length ?? 0 : like.length + (language === NONE ? 0 : m?.words.length ?? 0);
  const make = async (name: string) => { setBusy(name); try { router.push(`/e/${(await createPage({ typeId, title: name })).id}`); } catch (e) { toast({ title: "The page wasn’t made", description: messageOf(e), error: true }); setBusy(null); } };
  const ask = async () => { setBusy("claude"); try { setAsked((await call<{ names: (NameIdea & { why: string })[] }>("/api/assistant/names", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ typeIds: [typeId], languageId: language === NONE ? null : language, like: own, about, kind: type?.name ?? "Name" }) })).names); } catch (e) { toast({ title: "Claude had no names this time", description: messageOf(e), error: true }); } finally { setBusy(null); void desk.refreshStatus(); } };
  const row = (n: NameIdea & { why?: string }) => (
    <li key={n.name} data-accent={look.accent} className="flex items-start gap-2 rounded-card border bg-panel p-3 shadow-lit">
      <div className="min-w-0 grow"><p className={cx("break-words font-semibold", titleFace(n.name, look.face) === "display" ? "font-display text-section" : "font-reading text-title-sm")}>{n.name}</p>
        {(n.from || n.why) && <p className="mt-1 text-ui-xs text-muted">{n.why ?? n.from!.map((f) => `${f.title}, ${f.meaning || "no meaning yet"}`).join(" + ")}</p>}
        {n.near && <p className="mt-1 text-ui-xs text-ember">Close to {n.near}</p>}</div>
      <Tooltip label="Copy"><IconButton label={`Copy ${n.name}`} onClick={() => void navigator.clipboard.writeText(n.name).then(() => toast({ title: `Copied ${n.name}` }))}><CopyIcon /></IconButton></Tooltip>
      <Button size="sm" className="mt-1" aria-label={`Use ${n.name}`} loading={busy === n.name} onClick={() => void make(n.name)}>Use</Button>
    </li>
  );
  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <form className="grid content-start gap-6" onSubmit={(e) => { e.preventDefault(); setSeed((x) => x + 1); }}>
        <Field label="What needs a name" help={m && !words ? `Learns from ${m.like.length === 1 ? "1 name" : `${m.like.length} names`} you gave already` : undefined}>{(c) => <Combobox {...c} label="Type" placeholder="Choose a type" empty="No type has that name." value={typeId} onChange={(v) => { setType(v); setAsked(null); }} options={named.map((t) => ({ value: t.id, label: t.name }))} />}</Field>
        {languages.length > 0 && <Field label="Language">{(c) => <Select {...c} value={language} onValueChange={(v) => { setLanguage(v); setWay(v === NONE ? "sound" : way); }} options={[{ value: NONE, label: "None in particular" }, ...languages.map((l) => ({ value: l.id, label: l.title || "Untitled" }))]} />}</Field>}
        {language !== NONE && <RadioGroup label="How to use it" value={way} onValueChange={(v) => setWay(v as "sound" | "words")} options={[{ value: "sound", label: "Match its sound" }, { value: "words", label: "Join its words, with their meaning" }]} />}
        {!words && <div className="grid gap-2"><p className="text-ui-sm font-medium">Also sounds like</p><div className="rounded-control border border-control bg-canvas px-2 py-1"><TokenInput label="Names to sound like" placeholder="Add a name you like" values={own} onChange={keepOwn} /></div></div>}
        <Field label="Starts with">{(c) => <Input {...c} maxLength={12} value={first} onChange={(e) => setFirst(e.target.value)} />}</Field>
        <Field label="What it is or means" help={words ? "Words with this meaning come first" : "Used when you ask Claude"}>{(c) => <Textarea {...c} rows={2} maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-2"><Button type="submit" look="primary"><ArrowClockwiseIcon aria-hidden className="size-4" />More names</Button>{s.status?.ready && <Button loading={busy === "claude"} onClick={() => void ask()}><SparkleIcon aria-hidden className="size-4" />Ask Claude</Button>}</div>
      </form>
      <div className="grid grid-cols-1 content-start gap-6 lg:col-span-2">
        {asked && asked.length > 0 && <section><h2 className="mb-3 font-display text-section font-semibold">From Claude</h2><ul className="grid gap-3 md:grid-cols-2">{asked.map(row)}</ul></section>}
        <section aria-label="Names" aria-live="polite">
          {!list ? <Skeleton className="h-list" /> : list.length ? <ul className="grid gap-3 md:grid-cols-2">{list.map(row)}</ul> : (
            <EmptyState icon="quotes" title={words ? "No words to join yet" : "Nothing to learn from yet"} action={words ? <Button asChild><Link href={`/e/${language}`}>Open the language</Link></Button> : undefined}>{words ? "Add a few words with their meanings to this language, and they can be joined into names." : sources ? "Nothing fits. Try fewer starting letters." : "Type two or three names you like the sound of, and these will follow them. Once you have pages of this kind, it learns from those."}</EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}

/** A few names to pick from, where a new page is being named. */
export function NameIdeas({ typeId, onPick }: { typeId: string; onPick: (name: string) => void }) {
  const [got, setGot] = useState<(Material & { for: string }) | null>(null), [seed, setSeed] = useState(0), on = seed > 0, m = got?.for === typeId ? got : null, toast = useToast();
  useEffect(() => { if (!on || !typeId) return; const stop = new AbortController(); readNames([typeId], null, stop.signal).then((x) => setGot({ ...x, for: typeId }), (e) => { if (!stop.signal.aborted) toast({ title: "The names didn’t load", description: messageOf(e), error: true }); }); return () => stop.abort(); }, [on, typeId, toast]);
  const list = useMemo(() => (m ? likeThese(m.like, { count: 6, seed, taken: m.taken }).filter((n) => !n.near) : []), [m, seed]);
  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      {list.map((n) => <button key={n.name} type="button" onClick={() => onPick(n.name)} className="min-h-8 rounded-control border bg-raised px-2 font-reading text-ui-sm transition-colors hover:border-control max-md:min-h-touch">{n.name}</button>)}
      {m && !list.length && <span className="text-ui-xs text-muted">There aren’t enough names of this kind to learn from yet.</span>}
      <Button size="sm" look="quiet" onClick={() => setSeed(Math.floor(Math.random() * 1e6) + 1)}>{on ? "Others" : "Suggest names"}</Button>
      {on && <Link href={`/names?type=${typeId}`} className="text-ui-xs text-muted underline underline-offset-4">More ways</Link>}
    </div>
  );
}
