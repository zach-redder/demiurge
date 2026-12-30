import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EntryLink } from "@/components/world/entry-link";
import type { LanguageView } from "@/server/world/language";

const count = (n: number, one: string) => `${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`;
/** A few of its words, the way to the rest, and who speaks it. */
export function LanguageCard({ id, language: l }: { id: string; language: LanguageView }) {
  return (
    <section aria-label="Words and speakers" className="grid gap-4 rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit">
      <div className="grid gap-3">
        <h2 className="text-muted">{l.words || l.phrases ? `${count(l.words, "word")}, ${count(l.phrases, "phrase")}` : "No words yet"}</h2>
        {l.some.length > 0 && <dl className="grid gap-2">{l.some.map((w) => <div key={w.id}><dt className="font-reading font-semibold">{w.title}</dt><dd className="text-muted">{w.summary || "No meaning yet"}</dd></div>)}</dl>}
        <div className="flex flex-wrap gap-2"><Button size="sm" asChild><Link href={`/e/${id}/work`}>{l.words ? "Open the lexicon" : "Start the lexicon"}</Link></Button><Button size="sm" asChild><Link href={`/e/${id}/work?view=phrases`}>Phrasebook</Link></Button></div>
      </div>
      {l.speakers.length > 0 && <div><h2 className="mb-2 text-muted">Spoken by</h2><ul className="grid gap-2">{l.speakers.map((s) => <li key={s.id} className="min-w-0"><EntryLink entry={s} /></li>)}</ul></div>}
    </section>
  );
}
