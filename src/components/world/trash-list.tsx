"use client";

import { ArrowCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TypeMark } from "@/components/ui/entry";
import { EmptyState } from "@/components/ui/feedback";
import { Confirm } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { messageOf } from "@/lib/api";
import { deleteForever, restorePages } from "@/server/actions/entries";
import { useWorld, type Brief } from "./context";

export function TrashList({ items, days }: { items: (Brief & { deletedAt: Date | null })[]; days: number }) {
  const { lookOf } = useWorld(), toast = useToast(), [doomed, setDoomed] = useState<string[] | null>(null);
  const run = async (what: () => Promise<unknown>, done: string) => { try { await what(); toast({ title: done }); } catch (e) { toast({ title: "That didn’t work", description: messageOf(e), error: true }); } };
  if (!items.length) return <EmptyState icon="trash" title="The trash is empty">Pages you delete wait here for {days} days, with their links and history, in case you change your mind.</EmptyState>;
  const name = doomed?.length === 1 ? items.find((i) => i.id === doomed[0])?.title || "Untitled" : `${doomed?.length ?? 0} pages`;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-ui-sm text-muted">Each page is deleted for good {days} days after you moved it here.</p><Button look="danger" size="sm" onClick={() => setDoomed(items.map((i) => i.id))}>Empty the trash</Button></div>
      <ul className="rounded-card border bg-panel shadow-lit">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-b-0">
            <TypeMark type={lookOf(i)} />
            <div className="min-w-0 grow"><p className="truncate font-medium">{i.title || "Untitled"}</p><p className="text-ui-xs text-muted">Moved here {i.deletedAt && <When date={i.deletedAt} />}</p></div>
            <Button size="sm" onClick={() => void run(() => restorePages([i.id]), `${i.title || "The page"} is back`)}><ArrowCounterClockwiseIcon aria-hidden className="size-4" />Restore</Button>
            <Button size="sm" look="quiet" onClick={() => setDoomed([i.id])}><TrashIcon aria-hidden className="size-4" />Delete for good</Button>
          </li>
        ))}
      </ul>
      <Confirm open={Boolean(doomed)} onOpenChange={(o) => { if (!o) setDoomed(null); }} title={`Delete ${name} for good?`} description="The text, history, links and files go with it. This can’t be undone." action="Delete for good" onConfirm={() => { const ids = doomed; if (ids) void run(() => deleteForever(ids), "Deleted for good"); }} />
    </div>
  );
}
