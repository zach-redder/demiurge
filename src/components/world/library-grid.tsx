"use client";

import { FilmSlateIcon, MusicNotesIcon, UploadSimpleIcon, VideoIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, SearchInput } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { messageOf, upload } from "@/lib/api";
import { credits, type CreditKind } from "@/lib/world";
import { addVideo } from "@/server/actions/entries";
import type { LibraryItem } from "@/server/world/assets";

type Filters = { q?: string; kind?: string; credit?: string };
export function LibraryGrid({ items, filters }: { items: LibraryItem[]; filters: Filters }) {
  const router = useRouter(), path = usePathname(), toast = useToast(), input = useRef<HTMLInputElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [q, setQ] = useState(filters.q ?? ""), [left, setLeft] = useState(0), [over, setOver] = useState(false), [video, setVideo] = useState<{ url: string; error: string } | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (next: Filters) => router.replace(`${path}?${new URLSearchParams(Object.entries({ ...filters, ...next }).flatMap(([k, v]) => (v ? [[k, v]] : [])))}`, { scroll: false });
  const send = async (files: File[]) => {
    setLeft(files.length);
    for (const f of files) { try { await upload(f); } catch (e) { toast({ title: `${f.name} wasn’t added`, description: messageOf(e), error: true }); } setLeft((n) => n - 1); }
    router.refresh();
  };
  const link = async () => { if (!video) return; try { const r = await addVideo(video.url); if (r.id) { setVideo(null); router.refresh(); } else setVideo({ ...video, error: r.error ?? "" }); } catch (e) { setVideo({ ...video, error: messageOf(e) }); } };
  const add = <><Button data-edits look="primary" loading={left > 0} onClick={() => input.current?.click()}><UploadSimpleIcon aria-hidden className="size-4" />{left ? `${left} to go` : "Upload files"}</Button><Button data-edits onClick={() => setVideo({ url: "", error: "" })}><VideoIcon aria-hidden className="size-4" />Add a video link</Button></>;
  return (
    <div className={cx("grid gap-6 rounded-card", over && "outline-2 outline-offset-4 outline-brass")} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void send([...e.dataTransfer.files]); }}>
      <input ref={input} type="file" hidden multiple accept="image/png,image/jpeg,image/gif,image/webp,image/avif,audio/*" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void send(files); }} />
      {!items.length && !Object.values(filters).some(Boolean) ? <EmptyState icon="image" title="Nothing here yet" action={<div className="flex flex-wrap gap-2">{add}</div>}>Drop pictures and sounds here, or add them straight into any page. Each one keeps its credits and a list of where it’s used.</EmptyState> : <>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-menu grow"><SearchInput aria-label="Search the library" placeholder="Search names, descriptions and tools" value={q} onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(timer.current); timer.current = setTimeout(() => go({ q: v.trim() }), 200); }} /></div>
          <div className="w-menu"><Select aria-label="Kind" value={filters.kind ?? "any"} onValueChange={(v) => go({ kind: v === "any" ? "" : v })} options={[{ value: "any", label: "Any kind" }, { value: "image", label: "Pictures" }, { value: "audio", label: "Sounds" }, { value: "video", label: "Videos" }]} /></div>
          <div className="w-menu"><Select aria-label="Credit" value={filters.credit ?? "any"} onValueChange={(v) => go({ credit: v === "any" ? "" : v })} options={[{ value: "any", label: "Made by anyone" }, ...Object.entries(credits).map(([value, label]) => ({ value, label }))]} /></div>
          {add}
        </div>
        {!items.length && <p role="status" className="text-ui-sm text-muted">Nothing matches. Try another word or fewer filters.</p>}
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map(({ asset, title, uses }) => (
            <li key={asset.id}>
              <Link href={`/e/${asset.entryId}`} className="block overflow-hidden rounded-card border bg-panel shadow-lit transition hover:border-accent-line hover:shadow-glow">
                {asset.kind === "image" ? <Picture id={asset.id} alt="" className="aspect-square w-full object-cover" /> : <span className="grid aspect-square place-items-center text-muted">{asset.kind === "audio" ? <MusicNotesIcon aria-hidden className="size-12" /> : <FilmSlateIcon aria-hidden className="size-12" />}</span>}
                <span className="block p-3 text-ui-sm"><span className="block truncate font-medium">{title || "Untitled"}</span><span className="block truncate text-ui-xs text-muted">{credits[asset.credit as CreditKind]}, {uses === 1 ? "used once" : uses ? `used ${uses} times` : "not used yet"}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </>}
      <Dialog open={Boolean(video)} onOpenChange={(o) => { if (!o) setVideo(null); }} title="Add a video link">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void link(); }}>
          <Field label="Link" help="From YouTube, Instagram or TikTok" error={video?.error || undefined}>{(c) => <Input {...c} type="url" autoFocus value={video?.url ?? ""} onChange={(e) => setVideo({ url: e.target.value, error: "" })} />}</Field>
          <Button type="submit" look="primary" disabled={!video?.url.trim()} className="justify-self-end">Add video</Button>
        </form>
      </Dialog>
    </div>
  );
}
