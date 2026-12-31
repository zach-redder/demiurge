"use client";

import { ArrowsMergeIcon, ArrowsOutIcon, ArrowsVerticalIcon, ClockCounterClockwiseIcon, DotsThreeIcon, DownloadSimpleIcon, EyeSlashIcon, FlagIcon, ImageIcon, PaletteIcon, PanoramaIcon, PencilSimpleIcon, PenNibIcon, PushPinIcon, PushPinSlashIcon, StrategyIcon, SwapIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { usePresenting } from "@/components/world/presenting";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChartViewer } from "@/components/chart/viewer";
import { Relationships } from "@/components/people/circle";
import { FamilyTree } from "@/components/people/tree";
import { Gallery } from "@/components/place/gallery";
import { Gathered, PlaceCard, PlaceMaps } from "@/components/place/panels";
import { Globe } from "@/components/place/loader";
import type { AboutText } from "@/components/assistant/text-notes";
import { RichText, type Editor } from "@/components/editor/rich-text";
import { Button, IconButton } from "@/components/ui/button";
import { Callout } from "@/components/ui/content";
import { cx, type Accent } from "@/components/ui/cx";
import { CanonBadge, TypeMark } from "@/components/ui/entry";
import { EmptyState, SaveIndicator, type SaveState } from "@/components/ui/feedback";
import { Dialog, Menu, Tooltip } from "@/components/ui/overlays";
import { Combobox, Select } from "@/components/ui/pickers";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { useAside, useShell, useWorld } from "@/components/world/context";
import { ExportDialog } from "@/components/world/export-dialog";
import { ListenButton } from "@/components/world/listen";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { TokenInput } from "@/components/world/token-input";
import { getBrief } from "@/components/world/use-brief";
import { messageOf } from "@/lib/api";
import { Autosaver, dropDraft, readDraft, type Draft, type Patch, type SaveStatus } from "@/lib/autosave";
import { mentionsIn } from "@/lib/doc";
import { titleFace } from "@/lib/title-face";
import { canons, isLinkKind, type Canon, type FlagKind } from "@/lib/world";
import { changeType, clearFlag, flagSpot, mergePage, pinPage, restorePages, savePageTags, trashPages } from "@/server/actions/entries";
import type { Flag } from "@/server/world/flags";
import { Beats } from "@/components/story/beats";
import { PieceList, PiecePlace } from "@/components/story/piece-lists";
import { PieceTabs } from "@/components/story/piece-tabs";
import { ProductionBoard } from "@/components/story/production";
import { StageStrip } from "@/components/story/stage-strip";
import { standsAlone } from "@/lib/work";
import { tinted } from "@/lib/tint";
import { arrived, Face } from "@/components/world/travel";
import { AppearanceDialog } from "./appearance";
import { AssetPanel } from "./asset-panel";
import { Cover, coverFrom, MoveCover } from "./cover";
import { Fields, type Linked } from "./fields";
import { LanguageCard } from "./language-card";
import { LookCard } from "./look-card";
import { FlagDialog, FlagList } from "./flags";
import { AddLink, LinkGroups } from "./links";
import { JourneyStops, MiniMap, TrashQuestion } from "./on-map";
import { LocalGraph } from "./local-graph";
import { Outline, scrollTo, WordCount } from "./outline";
import { EntryTimeline } from "./entry-timeline";
import { TimesCard } from "./times";
import { QuietText } from "./quiet";
import type { EntryData } from "./types";

type Live = { version: number; status: SaveStatus };
const browserStore = { getItem: (k: string) => localStorage.getItem(k), setItem: (k: string, v: string) => localStorage.setItem(k, v), removeItem: (k: string) => localStorage.removeItem(k) };
const linkedOf = (data: EntryData) => {
  const out: Record<string, Linked[]> = {};
  for (const l of data.links) if (l.origin === "field" && l.outgoing && l.fieldId) (out[l.fieldId] ??= []).push({ id: l.entry.id, title: l.entry.title, brief: l.entry });
  return out;
};
/** Whether a kept copy says anything the page doesn't already say. */
function adds(d: Draft, { entry, ...data }: EntryData) {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), linked = linkedOf({ entry, ...data });
  return Object.entries(d.patch).some(([k, v]) => (k === "fields" ? Object.entries(v as object).some(([f, x]) => !same(x, entry.fields[f])) : !same(v, entry[k as keyof typeof entry])))
    || Object.entries(d.links).some(([f, ids]) => !same(ids, (linked[f] ?? []).map((l) => l.id)));
}

/**
 * Holds one page while it's open. The form below starts from `base`; when the server has something newer
 * (a restored version, a change from another tab) and nothing here is unsaved, the form starts again from that.
 */
export function EntryPage({ data }: { data: EntryData }) {
  const id = data.entry.id, presenting = usePresenting();
  const [base, setBase] = useState({ data, round: 0, pending: null as Draft | null, linked: linkedOf(data) }), [live, setLive] = useState<Live>({ version: data.entry.version, status: "saved" });
  const [draft, setDraft] = useState<Draft | null>(null);
  if (data.entry.version > live.version && live.status === "saved") {
    setBase((b) => ({ data, round: b.round + 1, pending: null, linked: linkedOf(data) }));
    setLive({ version: data.entry.version, status: "saved" });
  }
  const lookForDraft = useEffectEvent(() => {
    if (live.status !== "saved" || presenting) return;
    const found = readDraft(browserStore, id);
    if (found && adds(found, data)) queueMicrotask(() => setDraft(found)); else if (found) dropDraft(browserStore, id);
  });
  useEffect(() => lookForDraft(), []);
  const restore = async (d: Draft) => {
    const ids = [...new Set(Object.values(d.links).flat())], found = new Map((await Promise.all(ids.map(getBrief))).flatMap((b) => (b ? [[b.id, b] as const] : [])));
    const links = Object.fromEntries(Object.entries(d.links).map(([f, list]) => [f, list.flatMap((i): Linked[] => { const brief = found.get(i); return brief ? [{ id: i, title: brief.title, brief }] : []; })]));
    setBase((b) => ({ data: { ...data, entry: { ...data.entry, ...d.patch, canon: (d.patch.canon as Canon) ?? data.entry.canon, fields: { ...data.entry.fields, ...d.patch.fields } } }, round: b.round + 1, pending: d, linked: { ...linkedOf(data), ...links } }));
    setDraft(null);
  };
  return (
    <>
      {draft && (
        <div className="px-4 pt-4 md:px-12">
          <Callout accent="brass" icon="clock" title="There’s unsaved work from last time">
            <p>This computer kept changes from <When date={new Date(draft.at)} /> that never reached the server.</p>
            <div className="mt-3 flex gap-2"><Button size="sm" look="primary" onClick={() => void restore(draft)}>Bring them back</Button><Button size="sm" look="quiet" onClick={() => { dropDraft(browserStore, id); setDraft(null); }}>Discard</Button></div>
          </Callout>
        </div>
      )}
      <EntryForm key={base.round} base={base.data} linkedAtStart={base.linked} pending={base.pending} data={data} live={live} setLive={setLive} />
    </>
  );
}

const indicator: Record<SaveStatus, SaveState> = { saved: "saved", saving: "saving", offline: "offline", conflict: "stopped", gone: "stopped", refused: "stopped" };

function EntryForm({ base, linkedAtStart, pending, data, live, setLive }: { base: EntryData; linkedAtStart: Record<string, Linked[]>; pending: Draft | null; data: EntryData; live: Live; setLive: (f: (l: Live) => Live) => void }) {
  const { entry } = base, id = entry.id, router = useRouter(), toast = useToast(), { typeOf, lookOf, tags: allTags, types } = useWorld(), { focus, setFocus, slot } = useShell(), presenting = usePresenting();
  const type = typeOf(data.entry.typeId), story = data.story, stage = type?.fields.find((f) => f.key === "status"), releaseId = type?.fields.find((f) => f.key === "release")?.id;
  const [form, setForm] = useState({ title: entry.title, summary: entry.summary, aliases: entry.aliases, canon: entry.canon, accent: entry.accent, icon: entry.icon, imageId: entry.imageId, cover: entry.cover, authorNotes: entry.authorNotes, times: entry.times, fields: entry.fields });
  const [linked, setLinked] = useState(linkedAtStart), [tags, setTags] = useState(base.tags), [editor, setEditor] = useState<Editor | null>(null);
  const [open, setOpen] = useState<"look" | "image" | "cover" | "move" | "merge" | "type" | "trash" | "export" | null>(null), [flagging, setFlagging] = useState<{ about: string; save: (kind: FlagKind, note: string) => Promise<void> } | null>(null);

  const [saver] = useState(() => {
    let named = [...mentionsIn(entry.body).keys()].sort().join();
    const s: Autosaver = new Autosaver({
      id, version: entry.version, store: browserStore, countDays: data.part,
      onStatus: (status) => setLive((l) => ({ ...l, status })),
      onSaved: ({ patch, links }) => {
        setLive((l) => ({ ...l, version: s.version }));
        // Links show up elsewhere on the page and the title in the sidebar, so those are read again.
        const now = patch.body === undefined ? named : [...mentionsIn(patch.body).keys()].sort().join();
        if (now !== named || Object.keys(links).length || patch.title !== undefined || patch.times || (data.story && patch.fields)) router.refresh();
        named = now;
      },
    });
    return s;
  });
  const start = useEffectEvent(() => { if (pending && !saver.unsaved && live.status === "saved" && live.version === saver.version) saver.change(pending.patch, pending.links); });
  useEffect(() => { start(); }, []);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") void saver.flush(true); }, leave = (e: BeforeUnloadEvent) => { if (saver.unsaved) { void saver.flush(true); if (saver.status !== "saving") e.preventDefault(); } };
    document.addEventListener("visibilitychange", hide); window.addEventListener("beforeunload", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("beforeunload", leave); saver.close(); };
  }, [saver]);

  const set = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); saver.change(patch as Patch); };
  const act = async (what: () => Promise<unknown>, failed: string) => { try { await saver.flush(); await what(); return true; } catch (e) { toast({ title: failed, description: messageOf(e), error: true }); return false; } };

  const look = lookOf({ typeId: data.entry.typeId, accent: form.accent, icon: form.icon });
  const pinnedPages = useMemo(() => data.links.filter((l) => l.outgoing && l.origin === "pin").map((l) => l.entry), [data.links]), incoming = useMemo(() => data.links.filter((l) => !l.outgoing), [data.links]), outgoing = useMemo(() => data.links.filter((l) => l.outgoing), [data.links]);

  /* Flags */
  const unmark = useCallback((flagId: string) => {
    if (!editor) return;
    const { tr, doc, schema } = editor.state;
    doc.descendants((n, pos) => { for (const m of n.marks) if (m.type === schema.marks.flag && m.attrs.id === flagId) tr.removeMark(pos, pos + n.nodeSize, m); });
    if (tr.docChanged) editor.view.dispatch(tr);
  }, [editor]);
  const flagText = useCallback((quote: string, apply: (flagId: string, kind: string) => void) => setFlagging({ about: quote, save: async (kind, note) => {
    const flagId = crypto.randomUUID();
    apply(flagId, kind);
    try { await flagSpot({ id: flagId, entryId: id, kind, note, place: "text", quote: quote.slice(0, 2000) }); } catch (e) { unmark(flagId); throw e; }
  } }), [id, unmark]);
  const go = useCallback((f: Flag) => (f.place === "map" ? router.push(`/map?e=${id}`) : scrollTo(f.place === "text" ? document.querySelector(`mark[data-flag="${CSS.escape(f.id)}"]`) : f.place === "field" ? document.getElementById(`field-${f.fieldId}`) : document.getElementById("main"))), [router, id]);
  const resolve = (f: Flag) => void act(async () => { await clearFlag(f.id); if (f.place === "text") unmark(f.id); }, "That flag wasn’t resolved");
  const labelOf = (f: Flag) => (f.place === "text" ? `“${f.quote}”` : f.place === "field" ? type?.fields.find((x) => x.id === f.fieldId)?.label ?? "A removed field" : f.place === "map" ? "On the map" : "The whole page");
  // Links from the Flags page name the flag in the address.
  const arrive = useEffectEvent(() => { const f = data.flags.find((x) => `#flag-${x.id}` === window.location.hash); if (f) requestAnimationFrame(() => go(f)); });
  useEffect(() => { if (editor) arrive(); }, [editor]);

  useAside(useMemo(() => {
    const pad = (node: React.ReactNode) => <div className="px-4 pb-8">{node}</div>;
    return [
      { value: "backlinks", label: "Backlinks", content: pad(<LinkGroups links={incoming} empty="Nothing links here yet." />) },
      { value: "links", label: "Links", content: pad(<LinkGroups links={outgoing} empty="This page doesn’t link anywhere yet. Type [[ in the text to start." />) },
      { value: "timeline", label: "Timeline", content: pad(<EntryTimeline times={form.times} links={data.links} typeKey={type?.key} />) },
      { value: "outline", label: "Outline", content: editor ? <Outline editor={editor} /> : null },
    ];
  }, [incoming, outgoing, editor, form.times, data.links, type?.key]));

  const trash = (before?: () => Promise<unknown>) => void act(async () => {
    await before?.();
    router.push(type?.section ? `/${type.section}` : "/");
    await trashPages([id]);
    toast({ title: `${form.title || "The page"} is in the trash`, action: { label: "Undo", onClick: () => void restorePages([id]).then(() => router.push(`/e/${id}`), () => toast({ title: "It wasn’t restored", description: "You can restore it from the trash.", error: true })) } });
  }, "The page wasn’t moved to the trash");

  const about: AboutText | undefined = data.asset ? undefined : {
    id, title: () => form.title || "Untitled", flush: async () => { await saver.flush(); return !saver.unsaved; }, auto: !["inbox", "brainstorm", "scene_idea"].includes(type?.key ?? ""),
    summary: { get: () => form.summary, set: (summary) => set({ summary }) },
    facts: () => ({ empty: (type?.fields ?? []).filter((f) => (isLinkKind(f.kind) ? !linked[f.id]?.length : f.kind !== "image" && f.kind !== "color" && !form.fields[f.id])).map((f) => f.label), linked: [...new Set(outgoing.map((l) => l.entry.title).filter(Boolean))] }),
  };
  useEffect(() => arrived(), []);
  const { cover } = form, banner = focus ? null : cover, faced = !presenting && !cover && (type?.layout === "world" || ["character", "piece"].includes(type?.key ?? ""));
  const chooseCover = async (file: string) => { try { set({ cover: await coverFrom(file) }); } catch (e) { toast({ title: "The cover wasn’t added", description: messageOf(e), error: true }); } };
  const status = live.status, face = titleFace(form.title, look.face), pinned = data.entry.pinned;
  return (
    <main data-accent={look.accent} style={tinted(cover)} className="@container relative isolate pb-24">
      {banner && (form.imageId ? <Cover cover={banner} /> : <Face id={id}><Cover cover={banner} /></Face>)}
      {banner && open === "move" && <MoveCover cover={banner} onMove={(y) => set({ cover: { ...banner, y } })} onDone={() => setOpen(null)} />}
      {slot && !presenting && createPortal(<SaveIndicator state={indicator[status]} />, slot)}
      <h1 className="sr-only">{form.title || "Untitled"}</h1>
      <div className={cx("mx-auto px-4 md:px-12", banner ? "pt-under-cover" : "pt-8", focus ? "max-w-focus" : "max-w-page")}>
        {status === "conflict" && (
          <div role="alert" className="mb-6"><Callout accent="ember" icon="swap" title="This page changed somewhere else">
            <p>What you typed here isn’t saved yet. Whichever you choose, the other version stays in the history.</p>
            <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" look="primary" onClick={() => void saver.keepMine()}>Save mine on top</Button><Button size="sm" onClick={() => { saver.reset(saver.version); router.refresh(); }}>Use the other version</Button></div>
          </Callout></div>
        )}
        {status === "gone" && (
          <div role="alert" className="mb-6"><Callout accent="ember" icon="trash" title="This page is in the trash">
            <p>What you typed is kept on this computer. Restore the page to save it.</p>
            <Button size="sm" look="primary" className="mt-3" onClick={() => void restorePages([id]).then(() => saver.keepMine(), () => toast({ title: "The page wasn’t restored", description: "It may have been deleted for good.", error: true }))}>Restore the page</Button>
          </Callout></div>
        )}
        {status === "refused" && <div role="alert" className="mb-6"><Callout accent="ember" icon="shield" title="The last change wasn’t accepted"><p>The server couldn’t read it, so it’s kept on this computer. Undo your last change, or copy your text somewhere safe and reload the page.</p></Callout></div>}

        {faced && !focus && <Button data-edits size="sm" look="quiet" className="-ml-3 mb-3 md:ml-12" onClick={() => setOpen("cover")}><PanoramaIcon aria-hidden className="size-4" />Add a cover</Button>}
        <header className="flex items-start gap-4">
          {!focus && <div className="pt-1 max-md:hidden">{form.imageId || cover ? <TypeMark type={look} size="lg" /> : <Face id={id}><span className="block"><TypeMark type={look} size="lg" /></span></Face>}</div>}
          <div className="min-w-0 grow">
            <QuietText aria-label="Title" placeholder="Untitled" value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={500}
              className={cx("font-semibold", face === "display" ? "font-display text-display-sm md:text-display" : "font-reading text-title-sm md:text-title", form.canon === "Retired" && "text-muted line-through decoration-faint")} />
            {!focus && (!presenting || form.summary) && <QuietText aria-label="Summary" placeholder="One or two sentences that say what this is" value={form.summary} onChange={(e) => set({ summary: e.target.value })} maxLength={4000} className="mt-1 max-w-measure font-reading text-prose text-muted" />}
          </div>
          <div className="flex shrink-0">
            {!focus && !data.asset && <ListenButton />}
            {!focus && <Tooltip label="Focus" keys="F9"><IconButton label="Focus on the text" onClick={() => setFocus(true)}><ArrowsOutIcon /></IconButton></Tooltip>}
            {!focus && !presenting && <Menu align="end" trigger={<IconButton label="Page menu"><DotsThreeIcon weight="bold" /></IconButton>} list={[
              { label: pinned ? "Unpin" : "Pin to the sidebar", icon: pinned ? <PushPinSlashIcon /> : <PushPinIcon />, onSelect: () => void act(() => pinPage(id, !pinned), "That didn’t work") },
              { label: "Flag this page", icon: <FlagIcon />, onSelect: () => setFlagging({ about: form.title || "Untitled", save: async (kind, note) => { await flagSpot({ entryId: id, kind, note, place: "entry" }); } }) },
              { label: form.imageId ? "Change the image" : "Add an image", icon: <ImageIcon />, onSelect: () => setOpen("image") },
              ...(form.imageId ? [{ label: "Remove the image", icon: <ImageIcon />, onSelect: () => set({ imageId: null }) }] : []),
              { label: cover ? "Change the cover" : "Add a cover", icon: <PanoramaIcon />, onSelect: () => setOpen("cover") },
              ...(cover ? [{ label: "Move the cover", icon: <ArrowsVerticalIcon />, onSelect: () => { window.scrollTo({ top: 0 }); setOpen("move"); } }, { label: "Remove the cover", icon: <PanoramaIcon />, onSelect: () => { const was = cover; set({ cover: null }); toast({ title: "The cover is gone", action: { label: "Undo", onClick: () => set({ cover: was }) } }); } }] : []),
              { label: "Appearance", icon: <PaletteIcon />, onSelect: () => setOpen("look") },
              { label: "Change the type", icon: <SwapIcon />, disabled: Boolean(data.asset), onSelect: () => setOpen("type") },
              "divider",
              { label: "History", icon: <ClockCounterClockwiseIcon />, onSelect: () => router.push(`/e/${id}/history`) },
              { label: "Export", icon: <DownloadSimpleIcon />, onSelect: () => setOpen("export") },
              { label: "Merge into another page", icon: <ArrowsMergeIcon />, disabled: Boolean(data.asset), onSelect: () => setOpen("merge") },
              "divider",
              { label: "Move to trash", icon: <TrashIcon />, danger: true, onSelect: () => { if (data.places.length) setOpen("trash"); else trash(); } },
            ]} />}
          </div>
        </header>

        {!focus && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 md:pl-16">
            <div className="w-36 in-data-presenting:w-auto">{presenting ? <CanonBadge status={form.canon} /> : <Select aria-label="Canon status" value={form.canon} onValueChange={(v) => set({ canon: v as Canon })} options={canons.map((c) => ({ value: c, label: c, look: <CanonBadge status={c} /> }))} />}</div>
            <div className="min-w-0 grow"><TokenInput label="Tags" placeholder="Add a tag" values={tags} suggestions={allTags} onChange={(v) => { const before = tags; setTags(v); savePageTags(id, v).catch((e) => { setTags(before); toast({ title: "The tags weren’t saved", description: messageOf(e), error: true }); }); }} /></div>
          </div>
        )}

        {open === "export" && <ExportDialog open onOpenChange={() => setOpen(null)} id={id} what="page" secrets before={async () => { await saver.flush(); if (saver.unsaved) throw new Error("Your last changes haven’t been saved yet, so the file would miss them. Try again in a moment."); }} />}
        {!focus && data.workspace && !presenting && <div className="mt-4 md:pl-16"><Button asChild look={data.part ? "secondary" : "primary"}><Link href={data.workspace}><PenNibIcon aria-hidden className="size-icon" />Open in the workspace</Link></Button></div>}

        {!focus && stage && !presenting && <div className="mt-4 md:pl-16"><StageStrip stages={stage.options.choices ?? []} value={String(form.fields[stage.id] ?? "")} onChange={(v) => { setForm((x) => ({ ...x, fields: { ...x.fields, [stage.id]: v } })); saver.change({ fields: { [stage.id]: v } }); }} /></div>}

        <div className={cx("mt-8 grid gap-8", !focus && "@split:grid-cols-3")}>
          {!focus && (
            <div className={cx("grid content-start gap-4 @split:order-last", type?.layout === "chart" && "order-last")}>
              {form.imageId && <Face id={id}><Picture id={form.imageId} alt={form.title} loading="eager" className="w-full rounded-card border shadow-lit" /></Face>}
              {type && <Fields type={type} hide={["status"]} self={id} values={form.fields} linked={linked} flagged={new Set(data.flags.flatMap((f) => (f.fieldId ? [f.fieldId] : [])))}
                onValue={(f, v) => { setForm((x) => ({ ...x, fields: { ...x.fields, [f]: v } })); saver.change({ fields: { [f]: v } }); }}
                onLinks={(f, v) => { setLinked((x) => ({ ...x, [f]: v })); saver.change({}, { [f]: v.map((l) => l.id) }); }}
                onFlag={(f) => setFlagging({ about: f.label, save: async (kind, note) => { await flagSpot({ entryId: id, kind, note, place: "field", fieldId: f.id }); } })} />}
              {!presenting && !["inbox", "asset", "creator"].includes(type?.key ?? "") && <TimesCard value={form.times} typeKey={type?.key} onChange={(times) => set({ times })} />}
              {data.language && <LanguageCard id={id} language={data.language} />}
              {data.look && <LookCard id={id} title={form.title} summary={form.summary} look={data.look} />}
              {data.place && <PlaceCard place={data.place} />}
              {data.map && <MiniMap data={data.map} id={id} title={form.title} />}
              <FlagList flags={data.flags} labelOf={labelOf} onGo={go} onResolve={resolve} />
              {(!presenting || form.aliases.length > 0) && <div className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit"><p className="mb-1 text-muted">Other names</p><TokenInput label="Other names" placeholder="Add a name" comma={false} values={form.aliases} onChange={(v) => set({ aliases: v })} /></div>}
              {!presenting && <details className="rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit" open={Boolean(entry.authorNotes)}>
                <summary className="flex cursor-pointer items-center gap-2 text-muted"><EyeSlashIcon aria-hidden className="size-4" />Author notes</summary>
                <QuietText lines aria-label="Author notes" placeholder="Only ever for you: plans, doubts, secrets" value={form.authorNotes} onChange={(e) => set({ authorNotes: e.target.value })} className="mt-2" />
              </details>}
              <p data-edits className="px-4 text-ui-xs text-faint">Made <When date={entry.createdAt} />. <Link href={`/e/${id}/history`} className="underline underline-offset-4 transition-colors hover:text-text">History</Link></p>
            </div>
          )}
          <div className={cx("min-w-0", !focus && "@split:col-span-2")}>
            {data.asset && !focus && <div className="mb-8"><AssetPanel asset={data.asset} title={form.title} /></div>}
            {!focus && (type?.layout === "chart" || data.entry.drawing) && <div className="mb-8">{data.entry.drawing ? <ChartViewer id={id} d={data.entry.drawing} pages={pinnedPages} title={form.title} /> : <EmptyState icon="map" title="Nothing drawn yet" action={<Button asChild look="primary"><Link href={`/e/${id}/draw`}><PencilSimpleIcon aria-hidden className="size-icon" />Start drawing</Link></Button>}>Draw coasts, roads and towns, or put your own picture underneath and pin pages on it.</EmptyState>}</div>}
            {!focus && (data.board || data.entry.onBoard !== undefined) && <div className="mb-8 flex flex-wrap items-center gap-4"><Button asChild look="primary"><Link href={`/e/${id}/board`}><StrategyIcon aria-hidden className="size-icon" />Open the board</Link></Button><p className="text-ui-sm text-muted">{data.entry.onBoard ? `${data.entry.onBoard} ${data.entry.onBoard === 1 ? "thing" : "things"} on it` : "Nothing on it yet"}</p></div>}
            {!focus && type?.layout === "world" && data.places.length > 0 && <div className="mb-8"><Globe id={id} title={form.title} /></div>}
            {!focus && type?.key === "journey" && <JourneyStops id={id} links={data.links} />}
            {!focus && story?.kind === "beats" && <Beats id={id} view={story} />}
            {!focus && story?.kind === "pieces" && <PieceList view={story} />}
            <PieceTabs on={!focus && story?.kind === "piece"} production={story?.kind === "piece" && <ProductionBoard data={story.production} entryId={id} />} place={story?.kind === "piece" && <PiecePlace view={story} release={releaseId ? (form.fields[releaseId] as string | undefined) ?? null : null} />}>
            <RichText value={entry.body} label="Text" placeholder="Write, or type / for blocks and [[ for links" className={focus ? "max-w-focus" : "max-w-measure"} onChange={(read) => saver.bodyChanged(read)} onReady={setEditor} onFlag={flagText} about={about} onFlagClick={(flagId) => { const f = data.flags.find((x) => x.id === flagId); if (f) toast({ title: f.note || "Flagged", description: "Resolve it when it’s done.", action: { label: "Resolve", onClick: () => resolve(f) } }); }} />
            <p data-aids className="mt-6 text-ui-xs text-faint">{editor && <WordCount editor={editor} />}</p>
            </PieceTabs>
          </div>
        </div>

        {!focus && (
          <div className="mt-12 grid grid-cols-1 gap-12 border-t pt-8">
            {data.place && <><Gathered place={data.place} /><PlaceMaps id={id} title={form.title} maps={data.place.maps} /></>}
            {data.people && <>{data.people.kind === "character" && <Relationships id={id} title={form.title} view={data.people} links={data.links} />}<FamilyTree id={id} title={form.title} view={data.people} /></>}
            {data.gallery && (data.gallery.length > 0 || type?.layout === "world" || type?.key === "character") && <Gallery id={id} title={form.title} shots={data.gallery} />}
            <div className="grid gap-8 @split:grid-cols-2">
              <section aria-labelledby="incoming"><h2 id="incoming" className="mb-4 font-display text-section font-semibold">Links here</h2><LinkGroups links={incoming} empty="Nothing links here yet. Type [[ on any page and choose this one." /></section>
              <section aria-labelledby="outgoing"><div className="mb-4 flex items-center justify-between gap-3"><h2 id="outgoing" className="font-display text-section font-semibold">Links from here</h2>{!presenting && <AddLink self={{ id, title: form.title || "This page" }} />}</div><LinkGroups links={outgoing} empty="Fill in a fact, type [[ in the text, or add a link." /></section>
            </div>
            {data.links.length > 0 && <LocalGraph id={id} title={form.title} stamp={data.links.map((l) => l.id).join()} />}
          </div>
        )}
      </div>

      <AppearanceDialog open={open === "look"} onOpenChange={(o) => setOpen(o ? "look" : null)} accent={look.accent as Accent} icon={look.icon} own={Boolean(form.accent || form.icon)} onChange={set} />
      <MediaPicker open={open === "image"} onOpenChange={(o) => setOpen(o ? "image" : null)} kind="image" onPick={([a]) => set({ imageId: a })} />
      <MediaPicker open={open === "cover"} onOpenChange={(o) => setOpen(o ? "cover" : null)} kind="image" onPick={([a]) => void chooseCover(a)} />
      <PagePicker open={open === "merge"} onOpenChange={(o) => setOpen(o ? "merge" : null)} title="Add this page’s text to the end of…" canCreate={false} exclude={[id]} onPick={(t) => void act(async () => { router.push(`/e/${t.id}`); await mergePage(id, t.id); toast({ title: `Merged into ${t.title}`, description: "The old page is in the trash." }); }, "The pages weren’t merged")} />
      <Dialog open={open === "type"} onOpenChange={(o) => setOpen(o ? "type" : null)} title="Change the type" description="The text, links and history stay. Facts the new type doesn’t have are hidden, not lost.">
        <Combobox label="Type" placeholder="Choose a type" empty="No type has that name." value={data.entry.typeId} options={types.filter((t) => standsAlone(t)).map((t) => ({ value: t.id, label: t.name }))} onChange={(t) => { setOpen(null); void act(() => changeType(id, t), "The type wasn’t changed"); }} />
      </Dialog>
      {open === "trash" && <TrashQuestion title={form.title} places={data.places} id={id} onClose={() => setOpen(null)} onTrash={trash} />}
      {flagging && <FlagDialog about={flagging.about} onClose={() => setFlagging(null)} onSave={flagging.save} />}
    </main>
  );
}
