import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { When } from "@/components/ui/when";
import { tinted } from "@/lib/tint";
import type { Resume } from "@/server/world/home";

/** The last lines written and where they stopped. One press goes back to that very place. */
export function Continue({ from: r }: { from: Resume }) {
  return (
    <section aria-labelledby="continue">
      <Link href={r.href} style={tinted(r.cover)} className="accent-light group block overflow-hidden rounded-card border border-accent-line bg-panel p-6 shadow-glow transition hover:bg-raised active:translate-y-px md:p-8">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><span id="continue" className="font-display text-section font-semibold">Continue {r.title || "Untitled"}</span><span className="text-ui-sm text-muted">{r.root ? `In ${r.root}, ` : ""}{r.root ? "" : "Last written "}<When date={r.at} /></span></span>
        <span className="mt-6 grid max-w-measure gap-3 text-pretty font-reading text-prose">{r.before.split("\n").map((line, i, all) => <span key={i}>{line}{i === all.length - 1 && <><span aria-hidden className="stopped-here" />{r.after && <span className="text-faint">{r.after}</span>}</>}</span>)}</span>
        <span className="mt-6 inline-flex items-center gap-2 text-ui-sm font-medium text-accent">Keep writing<ArrowRightIcon aria-hidden className="size-4 transition-transform group-hover:translate-x-1" /></span>
      </Link>
    </section>
  );
}
