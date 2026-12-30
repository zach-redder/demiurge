"use client";

import { ArrowCounterClockwiseIcon, ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RichText } from "@/components/editor/rich-text";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { InfoBox } from "@/components/ui/entry";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { messageOf } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import { restoreVersion } from "@/server/actions/entries";

const reasons: Record<string, string> = { created: "Created", edit: "Edited", restore: "Restored", import: "Imported", merge: "Merged" };
export function History({ entry, versions, chosen, shown }: {
  entry: { id: string; title: string; version: number }; versions: { id: string; version: number; reason: string; createdAt: Date }[]; chosen: string;
  shown: { title: string; summary: string; body: Doc | null; authorNotes: string; facts: { label: string; value: string }[] } | null;
}) {
  const router = useRouter(), toast = useToast(), [busy, setBusy] = useState(false), current = versions[0]?.id === chosen;
  const restore = async () => { setBusy(true); try { await restoreVersion(chosen); toast({ title: "Version restored", description: "What was there before is in the history too." }); router.push(`/e/${entry.id}`); } catch (e) { toast({ title: "That version wasn’t restored", description: messageOf(e), error: true }); setBusy(false); } };
  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-8 md:px-12">
      <Button asChild size="sm" look="quiet"><Link href={`/e/${entry.id}`}><ArrowLeftIcon aria-hidden className="size-4" />Back to the page</Link></Button>
      <h1 className="mt-4 font-reading text-title-sm font-semibold md:text-title">History of {entry.title || "Untitled"}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <nav aria-label="Versions" className="lg:order-last">
          <ol className="max-h-list overflow-y-auto rounded-card border bg-panel p-1 shadow-lit lg:max-h-graph">
            {versions.map((v, i) => (
              <li key={v.id}><Link scroll={false} href={`/e/${entry.id}/history?v=${v.id}`} aria-current={v.id === chosen ? "true" : undefined} className={cx("block rounded-control px-3 py-2 text-ui-sm transition-colors hover:bg-raised", v.id === chosen ? "bg-raised text-text" : "text-muted")}><span className="block"><When date={v.createdAt} exact /></span><span className="block text-ui-xs text-faint">{i === 0 ? "The page as it is now" : reasons[v.reason] ?? "Edited"}</span></Link></li>
            ))}
          </ol>
        </nav>
        {shown && (
          <article aria-label="Version" className="min-w-0 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4"><h2 className="min-w-0 font-reading text-title-sm font-semibold">{shown.title || "Untitled"}</h2>{!current && <Button look="primary" loading={busy} onClick={() => void restore()}><ArrowCounterClockwiseIcon aria-hidden className="size-4" />Restore this version</Button>}</div>
            {shown.summary && <p className="mt-2 max-w-measure font-reading text-prose text-muted">{shown.summary}</p>}
            {shown.facts.length > 0 && <div className="mt-6 max-w-measure"><InfoBox label="Facts" rows={shown.facts} /></div>}
            <div className="mt-6"><RichText key={chosen} value={shown.body} label="Text of this version" editable={false} className="max-w-measure" /></div>
            {shown.authorNotes && <section className="mt-6 max-w-measure rounded-card border bg-panel p-4"><h3 className="text-ui-sm font-medium text-muted">Author notes</h3><p className="mt-2 whitespace-pre-line text-ui-sm">{shown.authorNotes}</p></section>}
          </article>
        )}
      </div>
    </div>
  );
}
