"use client";

import { MusicNotesIcon, UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { call, messageOf, upload } from "@/lib/api";
import type { LibraryItem } from "@/server/world/assets";

/** Upload something new, or use what's already in the library. */
export function MediaPicker({ open, onOpenChange, kind, multiple, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; kind: "image" | "audio"; multiple?: boolean; onPick: (ids: string[]) => void }) {
  const [q, setQ] = useState(""), [items, setItems] = useState<LibraryItem[]>([]), [chosen, setChosen] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const stop = new AbortController();
    call<LibraryItem[]>(`/api/library?${new URLSearchParams({ kind, q })}`, { signal: stop.signal }).then((r) => setItems(r ?? [])).catch((e) => { if (!stop.signal.aborted) { setItems([]); setError(messageOf(e)); } });
    return () => stop.abort();
  }, [open, kind, q]);
  const finish = (ids: string[]) => { setChosen([]); setQ(""); setError(""); onOpenChange(false); if (ids.length) onPick(ids); };
  const send = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError("");
    const ids: string[] = [];
    try { for (const f of files) ids.push((await upload(f)).id); finish(ids); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  const noun = kind === "image" ? "picture" : "sound";
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); setChosen([]); }} title={`Add a ${noun}`} footer={multiple && chosen.length ? <Button look="primary" onClick={() => finish(chosen)}>Add {chosen.length}</Button> : undefined}>
      <div className="grid gap-4">
        <input ref={input} type="file" hidden multiple={multiple} accept={kind === "image" ? "image/png,image/jpeg,image/gif,image/webp,image/avif" : "audio/*"} onChange={(e) => void send(e.target.files)} />
        <Button look="primary" loading={busy} onClick={() => input.current?.click()}><UploadSimpleIcon aria-hidden className="size-4" />Upload {multiple ? `${noun}s` : `a ${noun}`}</Button>
        {error && <p role="alert" className="text-ui-sm text-danger">{error}</p>}
        <SearchInput aria-label="Search the library" placeholder="Search the library" value={q} onChange={(e) => setQ(e.target.value)} />
        {items.length ? (
          <ul className="grid grid-cols-3 gap-2">
            {items.map(({ asset, title }) => (
              <li key={asset.id}>
                <button type="button" aria-pressed={multiple ? chosen.includes(asset.id) : undefined} onClick={() => (multiple ? setChosen((c) => (c.includes(asset.id) ? c.filter((x) => x !== asset.id) : [...c, asset.id])) : finish([asset.id]))}
                  className="grid w-full gap-1 rounded-card border bg-panel p-1 text-left text-ui-xs text-muted transition hover:border-control aria-pressed:border-brass">
                  {asset.kind === "image" ? <Picture id={asset.id} alt="" className="aspect-square w-full rounded-control object-cover" /> : <span className="grid aspect-square place-items-center"><MusicNotesIcon aria-hidden className="size-8" /></span>}
                  <span className="truncate px-1">{title}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-ui-sm text-muted">{q ? "Nothing in the library matches." : "The library is empty. What you upload is kept there."}</p>}
      </div>
    </Dialog>
  );
}
