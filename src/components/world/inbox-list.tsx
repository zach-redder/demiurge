"use client";

import { ArrowsMergeIcon, FeatherIcon, LightbulbIcon, SwapIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/entry";
import { EmptyState } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { Combobox } from "@/components/ui/pickers";
import { Picture } from "@/components/ui/picture";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { messageOf } from "@/lib/api";
import { standsAlone } from "@/lib/work";
import { changeType, mergePage, restorePages, trashPages } from "@/server/actions/entries";
import { useShell, useWorld } from "./context";
import { PagePicker } from "./page-picker";

type Note = { id: string; title: string; text: string; createdAt: Date; pictures: string[]; tags: string[] };
export function InboxList({ notes }: { notes: Note[] }) {
  const { types, key } = useWorld(), { capture } = useShell(), toast = useToast(), router = useRouter();
  const [turning, setTurning] = useState<Note | null>(null), [merging, setMerging] = useState<Note | null>(null), [busy, setBusy] = useState("");
  const act = async (note: Note, what: () => Promise<unknown>, done: string, action?: { label: string; onClick: () => void }) => {
    setBusy(note.id);
    try { await what(); toast({ title: done, action }); } catch (e) { toast({ title: "That didn’t work", description: messageOf(e), error: true }); } finally { setBusy(""); }
  };
  const visit = (id: string) => ({ label: "Open", onClick: () => router.push(`/e/${id}`) });
  if (!notes.length) return <EmptyState icon="tray" title="All sorted" action={<Button look="primary" onClick={capture}><FeatherIcon aria-hidden className="size-4" />Capture an idea</Button>}>When an idea strikes, press Alt N or the feather at the top of any page. It lands here in seconds.</EmptyState>;
  return (
    <>
      <ul className="grid gap-4">
        {notes.map((n) => (
          <li key={n.id} aria-busy={busy === n.id} className="rounded-card border bg-panel p-4 shadow-lit">
            <div className="flex items-baseline justify-between gap-4"><h2 className="min-w-0 font-reading text-section font-semibold"><Link href={`/e/${n.id}`} className="transition-colors hover:text-brass">{n.title}</Link></h2><span className="shrink-0 text-ui-xs text-faint"><When date={n.createdAt} /></span></div>
            {n.text && n.text !== n.title && <p className="mt-2 line-clamp-4 max-w-measure whitespace-pre-line font-reading text-ui text-muted">{n.text}</p>}
            {n.pictures.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{n.pictures.map((p) => <Picture key={p} id={p} alt="" className="size-24 rounded-control object-cover" />)}</div>}
            {n.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{n.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" disabled={Boolean(busy)} onClick={() => setTurning(n)}><SwapIcon aria-hidden className="size-4" />Turn into…</Button>
              <Button size="sm" disabled={Boolean(busy)} onClick={() => setMerging(n)}><ArrowsMergeIcon aria-hidden className="size-4" />Add to a page</Button>
              <Button size="sm" disabled={Boolean(busy)} onClick={() => { const t = key("brainstorm"); if (t) void act(n, () => changeType(n.id, t.id), "Filed as a brainstorm", visit(n.id)); }}><LightbulbIcon aria-hidden className="size-4" />Brainstorm</Button>
              <Button size="sm" look="quiet" disabled={Boolean(busy)} onClick={() => void act(n, () => trashPages([n.id]), "Moved to the trash", { label: "Undo", onClick: () => void restorePages([n.id]).catch(() => toast({ title: "It wasn’t restored", error: true })) })}><TrashIcon aria-hidden className="size-4" />Trash</Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(turning)} onOpenChange={(o) => { if (!o) setTurning(null); }} title="Turn this into…" description={turning?.title}>
        <Combobox label="Type" placeholder="Choose a type" empty="No type has that name." value="" options={types.filter((t) => standsAlone(t) && t.key !== "inbox").map((t) => ({ value: t.id, label: t.name }))}
          onChange={(typeId) => { const n = turning; setTurning(null); if (n) void act(n, () => changeType(n.id, typeId), `Now a ${types.find((t) => t.id === typeId)?.name.toLowerCase()}`, visit(n.id)); }} />
      </Dialog>
      <PagePicker open={Boolean(merging)} onOpenChange={(o) => { if (!o) setMerging(null); }} title="Add this note to the end of…" canCreate={false} exclude={merging ? [merging.id] : []} onPick={(t) => { if (merging) void act(merging, () => mergePage(merging.id, t.id), `Added to ${t.title}`, visit(t.id)); }} />
    </>
  );
}
