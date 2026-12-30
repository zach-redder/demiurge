"use client";

import { CameraIcon, LinkIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState } from "react";
import { Button, Kbd } from "@/components/ui/button";
import { Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { messageOf, upload } from "@/lib/api";
import { capture } from "@/server/actions/entries";
import { useWorld } from "./context";
import { PagePicker } from "./page-picker";
import { TokenInput } from "./token-input";

const KEY = "demiurge-capture";
const kept = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
const keep = (text: string) => { try { if (text) localStorage.setItem(KEY, text); else localStorage.removeItem(KEY); } catch { /* Storage is full or off; the box still works */ } };

/** A small box for an idea in a hurry. What you type is kept in the browser until it reaches the Inbox. */
export function CaptureDialog({ onClose }: { onClose: () => void }) {
  const { tags: known } = useWorld(), toast = useToast(), file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(kept), [tags, setTags] = useState<string[]>([]), [pages, setPages] = useState<{ id: string; title: string }[]>([]), [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "save">(""), [error, setError] = useState(""), [picking, setPicking] = useState(false);
  useEffect(() => keep(text), [text]);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("photo"); setError("");
    try { for (const f of files) { const { id } = await upload(f); setPhotos((p) => [...p, id]); } } catch (e) { setError(messageOf(e)); } finally { setBusy(""); }
  };
  const save = async () => {
    if (busy || (!text.trim() && !photos.length)) return;
    setBusy("save"); setError("");
    try { await capture({ text, tags, linkIds: pages.map((p) => p.id), imageIds: photos }); keep(""); toast({ title: "It’s in your Inbox" }); onClose(); }
    catch { setError("That wasn’t saved. Your words are kept here, so try again."); setBusy(""); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Capture an idea">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Textarea autoFocus aria-label="Your idea" rows={5} placeholder="The first line becomes its title" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); } }} />
        {photos.length > 0 && <ul className="flex flex-wrap gap-2">{photos.map((id, i) => <li key={id} className="relative"><Picture id={id} alt={`Photo ${i + 1}`} className="size-16 rounded-control object-cover" /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((p) => p.filter((x) => x !== id))} className="absolute right-1 top-1 grid size-6 place-items-center rounded-control bg-overlay"><XIcon aria-hidden className="size-3" /></button></li>)}</ul>}
        <TokenInput label="Tags" placeholder="Add a tag" values={tags} suggestions={known} onChange={setTags} />
        {pages.length > 0 && <TokenInput label="Linked pages" placeholder="" values={pages.map((p) => p.title)} onChange={(v) => setPages((p) => p.filter((x) => v.includes(x.title)))} />}
        <input ref={file} type="file" hidden multiple accept="image/*" onChange={(e) => void add(e.target.files)} />
        {error && <p role="alert" className="text-ui-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button look="quiet" loading={busy === "photo"} onClick={() => file.current?.click()}><CameraIcon aria-hidden className="size-4" />Photo</Button>
          <Button look="quiet" onClick={() => setPicking(true)}><LinkIcon aria-hidden className="size-4" />Link</Button>
          <span className="ml-auto max-md:hidden"><Kbd>Ctrl Enter</Kbd></span>
          <Button type="submit" look="primary" className="max-md:ml-auto" loading={busy === "save"} disabled={!text.trim() && !photos.length}>Save to Inbox</Button>
        </div>
      </form>
      <PagePicker open={picking} onOpenChange={setPicking} title="Link to a page" exclude={pages.map((p) => p.id)} onPick={(p) => setPages((x) => [...x, p])} />
    </Dialog>
  );
}
