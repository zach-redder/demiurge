import { WarningIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { formatWhen } from "@/lib/release";
import type { StoryNews as News } from "@/server/world/insights";

const Heading = ({ children }: { children: string }) => <h2 className="mb-4 font-display text-section font-semibold">{children}</h2>;
const row = "flex min-h-touch items-center gap-4 border-b px-4 py-2 text-ui-sm transition-colors last:border-b-0 hover:bg-raised";
export function StoryNews({ news }: { news: News }) {
  const { making, next, threads, stages } = news;
  if (!making.length && !next.length && !threads.length) return null;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      {making.length > 0 && <section><Heading>In the works</Heading><ul className="overflow-hidden rounded-card border bg-panel shadow-lit">{making.map((p) => { const at = stages.indexOf(p.stage); return (
        <li key={p.id}><Link href={`/e/${p.id}`} className={row}><span className="min-w-0 grow"><span className="block truncate font-medium">{p.title}</span><span className="block text-ui-xs text-muted">{p.medium}</span></span><span aria-hidden className="flex gap-1 max-md:hidden">{stages.map((s, i) => <span key={s} className={i <= at ? "h-1 w-3 rounded-full bg-brass" : "h-1 w-3 rounded-full bg-line"} />)}</span><span className="w-16 shrink-0 text-right text-brass">{p.stage}</span></Link></li>
      ); })}</ul></section>}
      {next.length > 0 && <section><Heading>Out next</Heading><ol className="overflow-hidden rounded-card border bg-panel shadow-lit">{next.map((p) => <li key={p.id}><Link href={`/e/${p.id}`} className={row}><span className="min-w-0 grow"><span className="block truncate font-medium">{p.title}</span><span className="block text-ui-xs text-muted">{p.medium}</span></span><span className="shrink-0 text-muted">{formatWhen(p.release!)}</span></Link></li>)}</ol></section>}
      {threads.length > 0 && <section><Heading>Loose threads</Heading><ul className="overflow-hidden rounded-card border bg-panel shadow-lit">{threads.map((t) => <li key={t.id}><Link href={`/e/${t.id}`} className={row}><WarningIcon aria-hidden data-accent="ember" className="size-icon shrink-0 text-accent" /><span className="min-w-0"><span className="block truncate font-medium">{t.title}</span>{t.warnings.map((w) => <span key={w} className="block text-ui-xs text-muted">{w}</span>)}</span></Link></li>)}</ul></section>}
    </div>
  );
}
