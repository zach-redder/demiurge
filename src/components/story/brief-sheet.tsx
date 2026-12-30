"use client";

import { ArrowLeftIcon, DownloadSimpleIcon, PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Picture } from "@/components/ui/picture";
import { briefMarkdown, type BriefPage, type PieceBrief } from "@/lib/brief";
import { formatWhen } from "@/lib/release";

const Pages = ({ title, list }: { title: string; list: BriefPage[] }) => list.length > 0 && (
  <section className="mt-8"><h2 className="border-b pb-1 font-display text-section font-semibold">{title}</h2>
    <div className="mt-4 grid gap-6 md:grid-cols-2">{list.map((p) => <article key={p.id} className="flex break-inside-avoid gap-4">{p.imageId && <Picture id={p.imageId} alt="" className="size-24 shrink-0 rounded-card object-cover" />}<div className="min-w-0 text-ui-sm"><h3 className="font-reading text-prose font-semibold">{p.title}</h3>{p.summary && <p className="mt-1">{p.summary}</p>}{p.facts.length > 0 && <dl className="mt-2 grid gap-1">{p.facts.map((f) => <div key={f.label}><dt className="inline text-muted">{f.label}: </dt><dd className="inline">{f.value}</dd></div>)}</dl>}</div></article>)}</div>
  </section>
);
/** One page to send to a creator. Printing it gives dark ink on white, without the rest of the site. */
export function BriefSheet({ id, brief: b }: { id: string; brief: PieceBrief }) {
  const download = () => { const url = URL.createObjectURL(new Blob([briefMarkdown(b)], { type: "text/markdown" })), a = Object.assign(document.createElement("a"), { href: url, download: `${b.title.replace(/[^\p{L}\p{N}]+/gu, " ").trim() || "Brief"} brief.md` }); a.click(); URL.revokeObjectURL(url); };
  return (
    <div className="mx-auto max-w-split px-4 pb-24 pt-8 md:px-12 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-2 print:hidden"><Button asChild size="sm" look="quiet" className="mr-auto"><Link href={`/e/${id}`}><ArrowLeftIcon aria-hidden className="size-4" />Back to the piece</Link></Button><Button size="sm" onClick={download}><DownloadSimpleIcon aria-hidden className="size-4" />Download as Markdown</Button><Button size="sm" look="primary" onClick={() => window.print()}><PrinterIcon aria-hidden className="size-4" />Print or save as PDF</Button></div>
      <p className="mt-4 text-ui-sm text-muted print:hidden">Built from this piece’s cast, places and open commissions. Secret facts and author notes are left out.</p>
      <header className="mt-8 flex gap-6 print:mt-0">{b.imageId && <Picture id={b.imageId} alt="" className="size-poster shrink-0 rounded-card object-cover max-md:size-24" />}<div><h1 className="font-reading text-title-sm font-semibold md:text-title">{b.title}</h1><p className="mt-1 text-ui-sm text-muted">{[b.medium, b.series.length ? `part of ${b.series.join(" and ")}` : "", b.release ? `out ${formatWhen(b.release)}` : ""].filter(Boolean).join(", ")}</p>{(b.logline || b.summary) && <p className="mt-3 max-w-measure font-reading text-prose">{b.logline || b.summary}</p>}</div></header>
      {b.pitch && <p className="mt-6 max-w-measure whitespace-pre-line font-reading">{b.pitch}</p>}
      {b.asks.length > 0 && <section className="mt-8"><h2 className="border-b pb-1 font-display text-section font-semibold">What’s needed</h2><ul className="mt-3 list-disc pl-6 text-ui-sm">{b.asks.map((a, i) => <li key={i}>{a.ask}{a.dueOn ? `, by ${formatWhen(a.dueOn)}` : ""}</li>)}</ul></section>}
      <Pages title="Characters" list={b.cast} /><Pages title="Places" list={b.settings} />
      {!b.cast.length && !b.settings.length && <p className="mt-8 text-ui-sm text-muted print:hidden">Add a cast and settings to the piece, and they appear here.</p>}
    </div>
  );
}
