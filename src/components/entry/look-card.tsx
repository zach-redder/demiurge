"use client";

import { CopyIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Picture } from "@/components/ui/picture";
import { useCopyPrompt } from "@/components/work/copy-prompt";
import { buildPrompt, type LookData } from "@/lib/prompt";

/** How this looks, at a glance, and the prompt that goes with it. */
export function LookCard({ id, title, summary, look }: { id: string; title: string; summary: string; look: LookData }) {
  const copy = useCopyPrompt(), { sheet, guide } = look;
  return (
    <section aria-label="Reference sheet" className="grid gap-3 rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit">
      <h2 className="text-muted">Reference sheet</h2>
      {sheet && sheet.pictures.length > 0 && <ul className="grid grid-cols-4 gap-2">{sheet.pictures.slice(0, 4).map((p, i) => <li key={p}><Picture id={p} alt={`Approved picture ${i + 1} of ${title}`} className="aspect-square w-full rounded-control object-cover" /></li>)}</ul>}
      {sheet && sheet.palette.length > 0 && <ul className="flex flex-wrap gap-1">{sheet.palette.map((c, i) => <li key={i} className="size-6 rounded-control border" style={{ background: c.hex }}><span className="sr-only">{c.name} {c.hex}</span></li>)}</ul>}
      <div className="flex flex-wrap gap-2"><Button size="sm" asChild {...(sheet ? {} : { "data-edits": true })}><Link href={`/e/${id}/work?view=look`}>{sheet ? "Open the sheet" : "Start a sheet"}</Link></Button><Button size="sm" onClick={() => void copy(buildPrompt({ title, summary, sheet, guide }), sheet?.pictures.length ?? 0)}><CopyIcon aria-hidden className="size-4" />Copy prompt</Button></div>
    </section>
  );
}
