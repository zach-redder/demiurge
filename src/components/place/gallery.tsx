"use client";

import { ArrowLeftIcon, ArrowRightIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { QuietText } from "@/components/entry/quiet";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { MediaPicker } from "@/components/world/media-picker";
import { call, messageOf } from "@/lib/api";
import type { Shot } from "@/server/world/gallery";
import type { WorkChange } from "@/server/world/work-schemas";

/** Art and reference pictures of whatever this page is about. */
export function Gallery({ id, title, shots }: { id: string; title: string; shots: Shot[] }) {
  const router = useRouter(), toast = useToast(), [adding, setAdding] = useState(false), [open, setOpen] = useState<string | null>(null), [order, setOrder] = useState<string[] | null>(null);
  const list = order ? [...order.flatMap((x) => shots.find((s) => s.id === x) ?? []), ...shots.filter((s) => !order.includes(s.id))] : shots, at = list.findIndex((s) => s.id === open), shot = list[at];
  const send = async (...changes: WorkChange[]) => { try { for (const c of changes) await call(`/api/work/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c), keepalive: true }); } catch (e) { toast({ title: "The gallery wasn’t saved", description: messageOf(e), error: true }); setOrder(null); } router.refresh(); };
  const move = (by: number) => { const ids = list.map((s) => s.id), [x] = ids.splice(at, 1); ids.splice(at + by, 0, x); setOrder(ids); void send({ op: "pick.order", sourceId: id, slot: "gallery", ids }); };
  const remove = (s: Shot) => { setOpen(null); void send({ op: "pick.remove", id: s.id }); toast({ title: "Taken out of the gallery", description: "The picture is still in the library.", action: { label: "Undo", onClick: () => void send({ op: "pick.restore", id: s.id }) } }); };
  return (
    <section aria-labelledby="gallery">
      <div className="mb-4 flex items-center justify-between gap-3"><h2 id="gallery" className="font-display text-section font-semibold">Gallery</h2><Button data-edits size="sm" onClick={() => setAdding(true)}><PlusIcon aria-hidden className="size-4" />Add pictures</Button></div>
      {list.length ? (
        <ul className="grid grid-cols-2 gap-3 @split:grid-cols-4">{list.map((s, i) => (
          <li key={s.id}><button type="button" aria-label={`Open ${s.note || s.title || `picture ${i + 1}`}`} onClick={() => setOpen(s.id)} className="group block w-full overflow-hidden rounded-card border shadow-lit transition-colors hover:border-brass"><Picture id={s.file} alt="" className="aspect-square w-full object-cover" /></button></li>
        ))}</ul>
      ) : <p className="text-ui-sm text-muted">Art and reference pictures go here. Upload your own or choose from the library.</p>}
      <MediaPicker open={adding} onOpenChange={setAdding} kind="image" multiple onPick={(ids) => void send(...ids.map((assetId) => ({ op: "pick.add" as const, id: crypto.randomUUID(), sourceId: id, assetId, slot: "gallery" as const })))} />
      <Dialog open={Boolean(shot)} onOpenChange={(o) => { if (!o) setOpen(null); }} title={shot?.title || "Picture"}>
        {shot && <div className="grid gap-3">
          <Picture key={shot.id} id={shot.file} alt={shot.note || shot.title || `A picture of ${title}`} className="max-h-graph w-full rounded-card border object-contain" />
          <Caption key={`c${shot.id}`} value={shot.note} onSave={(note) => void send({ op: "pick.save", id: shot.id, note })} />
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" look="quiet" asChild><Link href={`/e/${shot.pageId}`}>Credits and details</Link></Button>
            <span className="ml-auto flex"><IconButton label="Move earlier" disabled={at === 0} onClick={() => move(-1)}><ArrowLeftIcon /></IconButton><IconButton label="Move later" disabled={at === list.length - 1} onClick={() => move(1)}><ArrowRightIcon /></IconButton><IconButton label="Take out of the gallery" onClick={() => remove(shot)}><TrashIcon /></IconButton></span>
          </div>
        </div>}
      </Dialog>
    </section>
  );
}
const PAUSE = 800;
/** Saves shortly after typing stops, and at once when it's left or closed, so no words are lost. */
function Caption({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value), now = useRef({ text: value, saved: value, onSave }), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = useCallback(() => { clearTimeout(timer.current); const n = now.current; if (n.text !== n.saved) { n.saved = n.text; n.onSave(n.text); } }, []);
  useEffect(() => { now.current.onSave = onSave; });
  useEffect(() => { const hide = () => { if (document.visibilityState === "hidden") keep(); }; document.addEventListener("visibilitychange", hide); return () => { document.removeEventListener("visibilitychange", hide); keep(); }; }, [keep]);
  return <QuietText lines aria-label="Caption" placeholder="Add a caption" maxLength={4000} value={text} onChange={(e) => { setText(e.target.value); now.current.text = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(keep, PAUSE); }} onBlur={keep} className="font-reading text-ui" />;
}
