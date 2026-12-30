"use client";

import { ArrowSquareOutIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RichText } from "@/components/editor/rich-text";
import { Button, IconButton } from "@/components/ui/button";
import { EntrySummary } from "@/components/ui/entry";
import { Skeleton } from "@/components/ui/feedback";
import { call, messageOf } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import { useWorld, type Brief } from "./context";

/** A second page in the side panel, to read while you write. */
export function Beside({ id, onClose }: { id: string; onClose: () => void }) {
  const { lookOf } = useWorld(), [state, setState] = useState<{ id: string; page?: Brief & { body: Doc | null }; error?: string } | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    call<Brief & { body: Doc | null }>(`/api/entries/${id}?full`, { signal: stop.signal }).then((page) => setState({ id, page })).catch((e) => { if (!stop.signal.aborted) setState({ id, error: messageOf(e) }); });
    return () => stop.abort();
  }, [id]);
  const now = state?.id === id ? state : null;
  return (
    <section aria-label="Second page" className="grid gap-4 px-4 pb-8">
      <div className="flex items-center justify-between">
        <Button size="sm" look="quiet" asChild><Link href={`/e/${id}`}><ArrowSquareOutIcon aria-hidden className="size-4" />Open the page</Link></Button>
        <IconButton label="Close the second page" onClick={onClose}><XIcon /></IconButton>
      </div>
      {now?.error ? <p className="text-ui-sm text-muted">{now.error}</p> : now?.page ? <>
        <EntrySummary title={now.page.title} type={lookOf(now.page)} summary={now.page.summary} canon={now.page.canon} />
        <RichText key={id} value={now.page.body} label={now.page.title} editable={false} />
      </> : <Skeleton className="h-menu" />}
    </section>
  );
}
