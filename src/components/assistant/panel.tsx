"use client";

import { ArrowClockwiseIcon, PaperPlaneRightIcon, StopIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/inputs";
import { Tabs } from "@/components/ui/nav";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { call, messageOf } from "@/lib/api";
import type { Idea, Proposed } from "@/lib/assistant";
import { dollars } from "@/lib/assistant";
import type { EditorNote, Named } from "@/lib/editor";
import type { Estimate } from "@/lib/editor-desk";
import { questionFor } from "@/lib/questions";
import { capture } from "@/server/actions/entries";
import { acceptPage } from "@/server/actions/assistant";
import { AnswerText } from "./answer";
import { useAnswers, useAssistant } from "./context";
import { NoteCard } from "./note-card";

const Heading = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => <div className="mb-3 flex min-h-8 items-center justify-between gap-2"><h3 className="text-ui-sm font-medium">{children}</h3>{aside}</div>;
const Quiet = ({ children }: { children: ReactNode }) => <p className="text-ui-sm text-muted">{children}</p>;
/** The text being worked on, or else the page in the address. */
export function useTarget() { const path = usePathname(), { s } = useAssistant(); return s.active ?? /^\/e\/([0-9a-f-]{36})/.exec(path)?.[1] ?? null; }
const post = <T,>(job: string, body: unknown, signal?: AbortSignal) => call<T>(`/api/assistant/${job}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });

function NoKey() { return <Quiet>Claude isn’t connected yet. <Link href="/settings?tab=assistant" className="text-text underline underline-offset-4">See how to connect it</Link>. Everything else on this panel that doesn’t need Claude works without it.</Quiet>; }
function Working() {
  const { desk, s } = useAssistant(), job = s.job; if (!job) return null;
  return (
    <div role="status" className="grid gap-2 rounded-card border bg-raised p-3 text-ui-sm">
      <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{job.label}</span><Button size="sm" look="quiet" onClick={() => desk.stop()}><StopIcon aria-hidden className="size-4" />Stop</Button></div>
      {job.total > 0 ? <div role="progressbar" aria-label={job.label} aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.done} className="h-1 overflow-hidden rounded-full bg-line"><div className="h-full origin-left bg-brass transition-transform" style={{ transform: `scaleX(${job.done / job.total})` }} /></div> : <p className="text-ui-xs text-muted">This can take a minute. You can keep writing.</p>}
    </div>
  );
}

/** Pages the text names without linking to them. Found on this computer, for nothing. */
function Unlinked({ id }: { id: string }) {
  const { desk, s } = useAssistant(), [pages, setPages] = useState<Named[] | null>(null);
  useEffect(() => { const stop = new AbortController(); call<Named[]>("/api/assistant/named", { signal: stop.signal }).then(setPages).catch(() => {}); return () => stop.abort(); }, [id]);
  // Read again whenever typing rests.
  const found = pages && s.moved >= 0 ? desk.textOf(id)?.unlinked(pages) ?? [] : []; if (!pages || !found.length) return null;
  return (
    <section className="border-t pt-4">
      <Heading>Named but not linked</Heading>
      <ul className="grid gap-1">{found.slice(0, 30).map((u) => <li key={u.id} className="flex items-center gap-2 text-ui-sm"><span className="min-w-0 grow truncate">{u.text}{u.text !== u.title && <span className="text-muted">, for {u.title}</span>}</span><Button size="sm" look="quiet" aria-label={`Link ${u.text}`} onClick={() => desk.textOf(id)?.link(u.id, pages)}>Link</Button></li>)}</ul>
    </section>
  );
}

function NotesTab() {
  const { desk, s } = useAssistant(), id = useTarget(), router = useRouter(), text = desk.textOf(s.active), [cost, setCost] = useState<(Estimate & { id: string }) | null>(null), [whole, setWhole] = useState<Estimate | "asking" | null>(null), ready = s.status?.ready, idle = !s.job;
  useEffect(() => { if (!ready || !s.active || !s.editing || !idle) return; let on = true; const id = s.active; desk.estimate(id, false).then((e) => { if (on) setCost({ ...e, id }); }, () => {}); return () => { on = false; }; }, [desk, ready, s.active, s.editing, idle]);
  if (!s.editing) return (
    <div className="grid gap-4">
      <Quiet>You’re in Writing. Nothing is marked and nothing is read, so you can draft in peace.</Quiet>
      <Button className="justify-self-start" onClick={() => desk.setEditing(true)}>Switch to Editing</Button>
      {text && <Unlinked id={text.id} />}
    </div>
  );
  const mine = id ? s.notes[id] ?? [] : [], here = cost?.id === s.active ? cost : null, parts = here?.piece ? here.parts : [], others = parts.filter((p) => p.id !== id && s.notes[p.id]?.length);
  const show = (n: EditorNote) => { const t = desk.textOf(n.entryId); if (t) t.show(n); };
  const ask = async () => { if (!s.active) return; setWhole("asking"); try { setWhole(await desk.estimate(s.active, true)); } catch { setWhole(null); } };
  return (
    <div className="grid gap-6">
      {s.status && !ready && <NoKey />}
      {s.error && <div role="alert" className="flex items-start gap-2 rounded-card border border-danger/40 p-3 text-ui-sm"><p className="grow">{s.error}</p><IconButton label="Hide this message" onClick={() => desk.clearError()}><XIcon /></IconButton></div>}
      <Working />
      {!s.job && ready && text && (whole && whole !== "asking" ? (
        <div className="grid gap-3 rounded-card border bg-raised p-3 text-ui-sm">
          <p>Reading {whole.scenes === 1 ? "one scene" : `all ${whole.scenes} scenes`} of “{whole.piece?.title}” costs about {dollars(whole.cost)}.{whole.unread > 0 && ` ${whole.unread} changed since they were last read, so it catches up on those first.`}</p>
          <div className="flex gap-2"><Button size="sm" look="primary" onClick={() => { void desk.checkAll(s.active!, whole.parts); setWhole(null); }}>Read it all</Button><Button size="sm" look="quiet" onClick={() => setWhole(null)}>Not now</Button></div>
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2"><Button size="sm" look="primary" onClick={() => void desk.check(text.id)}>Read this closely</Button>{parts.length > 1 && <Button size="sm" loading={whole === "asking"} onClick={() => void ask()}>The whole piece</Button>}</div>
          <p className="text-ui-xs text-muted">{here ? `About ${dollars(here.cost)}. ` : ""}Checks it against your world, your rules and what readers already know. To check a passage, select it.</p>
        </div>
      ))}
      {id && s.overall[id] && <p className="border-l-2 border-brass pl-3 font-reading">{s.overall[id]}</p>}
      <section aria-label="Notes" aria-live="polite">
        <Heading aside={id && s.reading.includes(id) ? <span className="text-ui-xs text-muted">Reading the spelling</span> : null}>{mine.length === 1 ? "1 note here" : `${mine.length} notes here`}</Heading>
        {mine.length ? <ul className="grid gap-3">{mine.map((n) => <li key={n.id} className="rounded-card border bg-canvas p-3 shadow-lit"><NoteCard note={n} onGo={n.place === "text" && desk.textOf(n.entryId) ? () => show(n) : undefined} /></li>)}</ul> : <Quiet>{text ? "Nothing to point out." : "Open a page or a scene to see its notes."}</Quiet>}
      </section>
      {others.length > 0 && here?.piece && <section><Heading>Elsewhere in this piece</Heading><ul className="grid gap-1">{others.map((p) => <li key={p.id}><button type="button" onClick={() => router.push(`/e/${p.id}`)} className="flex min-h-8 w-full items-center gap-2 rounded-control px-2 text-left text-ui-sm transition-colors hover:bg-raised max-md:min-h-touch"><span className="min-w-0 grow truncate">{p.title || "Untitled"}</span><span className="tabular-nums text-muted">{s.notes[p.id].length}</span></button></li>)}</ul></section>}
      {text && <Unlinked id={text.id} />}
    </div>
  );
}

function AskTab() {
  const { asker, desk, s } = useAssistant(), list = useAnswers(), id = useTarget(), [q, setQ] = useState(""), running = list.some((a) => a.running), end = useRef<HTMLDivElement>(null), n = list.length;
  useEffect(() => { if (n) end.current?.scrollIntoView({ block: "nearest" }); }, [n]);
  const send = () => { const t = q.trim(); if (!t || running) return; setQ(""); void asker.ask(t, id ?? undefined); };
  const name = desk.textOf(id)?.title();
  return (
    <div className="grid gap-6">
      {s.status && !s.status.ready ? <NoKey /> : <>
        {!list.length && <Quiet>Ask anything about your world. The answer uses only what you’ve written and links to the pages it came from.</Quiet>}
        {list.map((a) => (
          <article key={a.id} aria-busy={a.running} className="grid gap-3">
            <h3 className="font-reading text-ui font-semibold">{a.question}</h3>
            {a.running && !a.answer && <p role="status" className="text-ui-sm text-muted">{a.steps.at(-1) ?? "Thinking"}…</p>}
            {a.answer && <AnswerText text={a.answer} pages={a.pages} />}
            {a.error && <p role="alert" className="text-ui-sm text-muted">{a.error}</p>}
            {a.cost !== null && <p className="text-ui-xs text-faint">{dollars(a.cost)}</p>}
          </article>
        ))}
        <div ref={end} />
        <form className="sticky bottom-0 grid gap-2 bg-panel pb-4 pt-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <Textarea aria-label="Your question" rows={3} maxLength={4000} placeholder="Who knows about the treaty by chapter four?" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <div className="flex flex-wrap items-center gap-2">
            {running ? <Button size="sm" onClick={() => asker.stop()}><StopIcon aria-hidden className="size-4" />Stop</Button> : <Button size="sm" type="submit" look="primary" disabled={!q.trim()}><PaperPlaneRightIcon aria-hidden className="size-4" />Ask</Button>}
            {id && !running && <Button size="sm" onClick={() => void asker.summary(id, name ?? "This page")}>Sum up {name ? "this" : "this page"}</Button>}
            {n > 0 && <Button size="sm" look="quiet" className="ml-auto" onClick={() => asker.clear()}>Clear</Button>}
          </div>
        </form>
      </>}
    </div>
  );
}

/** A question worth answering, made from the page itself. The answer is an idea in the Inbox, linked to the page. */
export function Question({ make, links, onKept }: { make: (seed: number) => string; links: string[]; onKept?: () => void }) {
  const toast = useToast(), [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6)), [text, setText] = useState(""), [busy, setBusy] = useState(false), question = make(seed);
  const save = async () => { setBusy(true); try { await capture({ text: `${question}\n${text.trim()}`, tags: [], linkIds: links, imageIds: [] }); setText(""); setSeed((x) => x + 1); toast({ title: "It’s in your Inbox" }); onKept?.(); } catch (e) { toast({ title: "That wasn’t saved", description: messageOf(e), error: true }); } finally { setBusy(false); } };
  return (
    <form className="grid content-start gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p aria-live="polite" className="font-reading text-prose">{question}</p>
      <Textarea aria-label="Your answer" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Whatever comes first" />
      <div className="flex flex-wrap gap-2"><Button size="sm" type="submit" look="primary" loading={busy} disabled={!text.trim()}>Keep in the Inbox</Button><Button size="sm" look="quiet" onClick={() => setSeed((x) => x + 1)}><ArrowClockwiseIcon aria-hidden className="size-4" />Another question</Button></div>
    </form>
  );
}

function Proposal({ p, onDone }: { p: Proposed; onDone: () => void }) {
  const { types } = useWorld(), toast = useToast(), [name, setName] = useState(p.name), [summary, setSummary] = useState(p.summary), [busy, setBusy] = useState(false);
  const accept = async () => { setBusy(true); try { const { id } = await acceptPage({ typeId: p.typeId, title: name.trim(), summary: summary.trim() }); onDone(); toast({ title: `${name.trim()} has a page`, action: { label: "Open", onClick: () => window.open(`/e/${id}`, "_self") } }); } catch (e) { toast({ title: "The page wasn’t made", description: messageOf(e), error: true }); setBusy(false); } };
  return (
    <li className="grid gap-2 rounded-card border bg-canvas p-3 shadow-lit">
      <input aria-label="Name" value={name} maxLength={300} onChange={(e) => setName(e.target.value)} className="w-full rounded-control border border-transparent bg-transparent font-reading text-ui font-semibold hover:border-line focus:border-control" />
      <p className="text-ui-xs text-muted">{types.find((t) => t.id === p.typeId)?.name}</p>
      <Textarea aria-label={`Summary of ${p.name}`} rows={3} value={summary} maxLength={2000} onChange={(e) => setSummary(e.target.value)} />
      <div className="flex gap-2"><Button size="sm" loading={busy} disabled={!name.trim()} onClick={() => void accept()}>Make the page</Button><Button size="sm" look="quiet" onClick={onDone}>Discard</Button></div>
    </li>
  );
}
type Made = { for: string; ideas?: Idea[]; pages?: Proposed[]; prompt?: string };
function IdeasTab() {
  const { desk, s } = useAssistant(), id = useTarget(), toast = useToast(), [made, setMade] = useState<Made | null>(null), [busy, setBusy] = useState<"ideas" | "pages" | "picture" | null>(null), [about, setAbout] = useState(""), text = desk.textOf(id), ready = s.status?.ready;
  const now = made?.for === id ? made : null;
  const run = async (what: "ideas" | "pages" | "picture") => {
    if (!id) return; setBusy(what);
    try {
      if (text && !(await text.flush())) throw new Error("Your last changes haven’t been saved yet. Try again in a moment.");
      const r = await post<{ ideas?: Idea[]; pages?: Proposed[]; prompt?: string }>(what, what === "ideas" ? { id, about } : { id }); setMade({ for: id, ...(now ?? {}), ...r });
      if (what === "pages" && !r.pages?.length) toast({ title: "No new names here", description: "Everything named in this text already has a page." });
    } catch (e) { toast({ title: "That didn’t work", description: messageOf(e), error: true }); } finally { setBusy(null); void desk.refreshStatus(); }
  };
  if (!id) return <Quiet>Open a page or a scene to find ideas in it.</Quiet>;
  return (
    <div className="grid gap-6">
      {text && <section><Heading>A question for you</Heading><Question key={id} links={[id]} make={(seed) => questionFor({ title: text.title(), ...text.facts() }, seed)} /></section>}
      <section className="grid gap-3 border-t pt-4">
        <Heading>Ways this could go</Heading>
        {!ready && s.status ? <NoKey /> : <>
          <Quiet>Openings that grow from threads you left open. The story stays yours to write.</Quiet>
          <Textarea aria-label="What you’re wondering about" rows={2} maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="What you’re wondering about, if anything" />
          <Button size="sm" className="justify-self-start" loading={busy === "ideas"} disabled={Boolean(busy)} onClick={() => void run("ideas")}>Find openings</Button>
          {busy === "ideas" && <Skeleton className="h-24" />}
          {now?.ideas && <ul className="grid gap-3">{now.ideas.map((i) => (
            <li key={i.title} className="grid gap-2 rounded-card border bg-canvas p-3 text-ui-sm shadow-lit">
              <p className="font-reading text-ui font-semibold">{i.title}</p><p>{i.question}</p><p className="text-muted">{i.because}</p>
              {i.pages.length > 0 && <p className="text-ui-xs text-muted">From {i.pages.map((p, n) => <span key={p.id}>{n > 0 && ", "}<Link href={`/e/${p.id}`} className="text-text underline underline-offset-4">{p.title}</Link></span>)}</p>}
              <Button size="sm" look="quiet" className="justify-self-start" onClick={() => void capture({ text: `${i.title}\n${i.question}\n${i.because}`, tags: [], linkIds: [id, ...i.pages.map((p) => p.id).filter((p) => p !== id)], imageIds: [] }).then(() => toast({ title: "It’s in your Inbox" }), (e) => toast({ title: "That wasn’t saved", description: messageOf(e), error: true }))}>Keep in the Inbox</Button>
            </li>
          ))}</ul>}
        </>}
      </section>
      {ready && <>
        <section className="grid gap-3 border-t pt-4">
          <Heading>Pages worth making</Heading><Quiet>Finds new names in this text and drafts a line for each, from what you wrote.</Quiet>
          <Button size="sm" className="justify-self-start" loading={busy === "pages"} disabled={Boolean(busy)} onClick={() => void run("pages")}>Look for new names</Button>
          {now?.pages && now.pages.length > 0 && <ul className="grid gap-3">{now.pages.map((p) => <Proposal key={p.name} p={p} onDone={() => setMade((m) => m && { ...m, pages: m.pages?.filter((x) => x.name !== p.name) })} />)}</ul>}
        </section>
        <section className="grid gap-3 border-t pt-4">
          <Heading>A picture of this</Heading><Quiet>Describes how it looks, for an artist or an image tool.</Quiet>
          <Button size="sm" className="justify-self-start" loading={busy === "picture"} disabled={Boolean(busy)} onClick={() => void run("picture")}>Draft a description</Button>
          {now?.prompt !== undefined && <><Textarea aria-label="Description of the picture" rows={6} value={now.prompt} onChange={(e) => setMade({ ...now, prompt: e.target.value })} /><Button size="sm" look="quiet" className="justify-self-start" onClick={() => void navigator.clipboard.writeText(now.prompt ?? "").then(() => toast({ title: "Copied" }))}>Copy</Button></>}
        </section>
      </>}
    </div>
  );
}

export type AssistantTab = "notes" | "ask" | "ideas";
/** The editor's side of the page: what it noticed, answers about the world, and things to think about. */
export function AssistantPanel({ tab, onTab, onClose }: { tab: AssistantTab; onTab: (t: AssistantTab) => void; onClose: () => void }) {
  const pad = (node: ReactNode) => <div className="px-4 pb-8">{node}</div>;
  return (
    <section aria-label="Assistant" className="relative">
      <IconButton label="Close the assistant" className="absolute right-2 top-0 z-10 max-lg:hidden" onClick={onClose}><XIcon /></IconButton>
      <Tabs label="Assistant" value={tab} onValueChange={(v) => onTab(v as AssistantTab)} tabs={[{ value: "notes", label: "Notes", content: pad(<NotesTab />) }, { value: "ask", label: "Ask", content: pad(<AskTab />) }, { value: "ideas", label: "Ideas", content: pad(<IdeasTab />) }]} />
    </section>
  );
}
