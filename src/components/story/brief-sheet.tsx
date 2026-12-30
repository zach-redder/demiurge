"use client";

import { ArrowLeftIcon, DownloadSimpleIcon, PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Picture } from "@/components/ui/picture";
import { ExportDialog } from "@/components/world/export-dialog";
import { lookFacts, type BriefPage, type PieceBrief } from "@/lib/brief";
import type { Look } from "@/lib/prompt";
import { formatWhen } from "@/lib/release";

const Facts = ({ list }: { list: { label: string; value: string }[] }) => <dl className="mt-3 grid gap-1 text-ui-sm">{list.map((f, i) => <div key={i} className="grid grid-cols-4 gap-3"><dt className="text-muted">{f.label}</dt><dd className="col-span-3 whitespace-pre-line">{f.value}</dd></div>)}</dl>;
const Shots = ({ look, of }: { look: Look; of: string }) => look.pictures.length > 0 && <ul className="mt-3 grid grid-cols-3 gap-2">{look.pictures.slice(0, 3).map((p, i) => <li key={p}><Picture id={p} alt={`Reference ${i + 1} for ${of}`} className="w-full rounded-card" /></li>)}</ul>;
const Pages = ({ title, list }: { title: string; list: BriefPage[] }) => list.length > 0 && (
  <section className="mt-8"><h2 className="border-b pb-1 font-display text-section font-semibold">{title}</h2>
    <div className="mt-4 grid gap-6 md:grid-cols-2">{list.map((p) => <article key={p.id} className="flex break-inside-avoid gap-4">{p.imageId && <Picture id={p.imageId} alt="" className="size-24 shrink-0 rounded-card object-cover" />}<div className="min-w-0 text-ui-sm"><h3 className="font-reading text-prose font-semibold">{p.title}</h3>{p.summary && <p className="mt-1">{p.summary}</p>}{p.facts.length + lookFacts(p.look).length > 0 && <dl className="mt-2 grid gap-1">{[...p.facts, ...lookFacts(p.look)].map((f) => <div key={f.label}><dt className="inline text-muted">{f.label}: </dt><dd className="inline">{f.value}</dd></div>)}</dl>}{p.look && <Shots look={p.look} of={p.title} />}</div></article>)}</div>
  </section>
);
/** One page to send to a creator. Printing it gives dark ink on white, without the rest of the site. */
export function BriefSheet({ id, brief: b }: { id: string; brief: PieceBrief }) {
  const [taking, setTaking] = useState(false), look = lookFacts(b.guide);
  return (
    <div className="mx-auto max-w-split px-4 pb-24 pt-8 md:px-12 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-2 print:hidden"><Button asChild size="sm" look="quiet" className="mr-auto"><Link href={`/e/${id}`}><ArrowLeftIcon aria-hidden className="size-4" />Back to the piece</Link></Button><Button size="sm" onClick={() => setTaking(true)}><DownloadSimpleIcon aria-hidden className="size-4" />Export</Button><Button size="sm" look="primary" onClick={() => window.print()}><PrinterIcon aria-hidden className="size-4" />Print</Button>{taking && <ExportDialog open onOpenChange={setTaking} id={id} what="brief" />}</div>
      <p className="mt-4 text-ui-sm text-muted print:hidden">Built from this piece’s cast, places and open commissions. Secret facts and author notes are left out.</p>
      <header className="mt-8 flex gap-6 print:mt-0">{b.imageId && <Picture id={b.imageId} alt="" className="size-poster shrink-0 rounded-card object-cover max-md:size-24" />}<div><h1 className="font-reading text-title-sm font-semibold md:text-title">{b.title}</h1><p className="mt-1 text-ui-sm text-muted">{[b.medium, b.series.length ? `part of ${b.series.join(" and ")}` : "", b.release ? `out ${formatWhen(b.release)}` : ""].filter(Boolean).join(", ")}</p>{(b.logline || b.summary) && <p className="mt-3 max-w-measure font-reading text-prose">{b.logline || b.summary}</p>}</div></header>
      {b.pitch && <p className="mt-6 max-w-measure whitespace-pre-line font-reading">{b.pitch}</p>}
      {b.asks.length > 0 && <section className="mt-8"><h2 className="border-b pb-1 font-display text-section font-semibold">What’s needed</h2><ul className="mt-3 list-disc pl-6 text-ui-sm">{b.asks.map((a, i) => <li key={i}>{a.ask}{a.dueOn ? `, by ${formatWhen(a.dueOn)}` : ""}</li>)}</ul></section>}
      {b.guide && (look.length > 0 || b.guide.pictures.length > 0) && <section className="mt-8"><h2 className="border-b pb-1 font-display text-section font-semibold">How it should look</h2><Facts list={look} /><Shots look={b.guide} of="the style guide" /></section>}
      <Pages title="Characters" list={b.cast} /><Pages title="Places" list={b.settings} />
      {!b.cast.length && !b.settings.length && <p className="mt-8 text-ui-sm text-muted print:hidden">Add a cast and settings to the piece, and they appear here.</p>}
    </div>
  );
}
