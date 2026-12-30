import Link from "next/link";
import type { ReactNode } from "react";
import type { Answered } from "@/lib/asker";

/** Writes out an answer: paragraphs, lists, bold words, and a link wherever a page is cited. */
export function AnswerText({ text, pages }: Pick<Answered, "pages"> & { text: string }) {
  const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*\n]+\*\*|\[\[[0-9a-f]{0,8}(?:\]\]|$))/g).map((x, i) => {
    if (x.startsWith("**") && x.length > 4) return <strong key={i} className="font-semibold">{inline(x.slice(2, -2))}</strong>;
    if (!x.startsWith("[[")) return x;
    const page = pages[x.slice(2, 10)]; if (!page) return null;
    return <Link key={i} href={`/e/${page.id}`} className="mx-1 rounded-control bg-raised px-1 text-ui-xs text-brass transition-colors hover:text-text">{page.title || "Untitled"}</Link>;
  });
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) { const line = raw.trim(), list = /^([-•]|\d+\.) /.test(line); if (!line) { blocks.push({ list: false, lines: [] }); continue; } const last = blocks.at(-1); if (last && last.list === list && last.lines.length) last.lines.push(line); else blocks.push({ list, lines: [line] }); }
  return <div className="grid gap-3 text-ui-sm">{blocks.filter((b) => b.lines.length).map((b, i) => (b.list ? <ul key={i} className="grid list-disc gap-1 pl-4 marker:text-brass">{b.lines.map((l, j) => <li key={j}>{inline(l.replace(/^([-•]|\d+\.) /, ""))}</li>)}</ul> : <p key={i}>{inline(b.lines.join(" ").replace(/^#+ /, ""))}</p>))}</div>;
}
