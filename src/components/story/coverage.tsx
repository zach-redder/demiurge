"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { RadioGroup } from "@/components/ui/inputs";
import { EntryLink } from "@/components/world/entry-link";
import type { Coverage, CoverageRow } from "@/server/world/insights";

const Gap = ({ title, children, empty }: { title: string; children: ReactNode[]; empty: string }) => (
  <section><h2 className="mb-3 font-display text-section font-semibold">{title}{children.length > 0 && <span className="ml-2 font-ui text-ui-sm font-regular text-muted">{children.length}</span>}</h2>{children.length ? <ul className="flex flex-wrap gap-x-6 gap-y-2 text-ui-sm">{children}</ul> : <p className="text-ui-sm text-muted">{empty}</p>}</section>
);
const shade = (n: number) => (n === 0 ? "" : n === 1 ? "bg-brass/20" : n === 2 ? "bg-brass/40" : n < 5 ? "bg-brass/70 text-canvas" : "bg-brass text-canvas");

export function CoverageView({ data }: { data: Coverage }) {
  const [of, setOf] = useState<"characters" | "places">("characters"), rows = data[of], none = (list: CoverageRow[]) => list.filter((r) => !r.total).map((r) => <li key={r.id}><EntryLink entry={r} /></li>);
  if (!data.pieces) return <p className="max-w-measure font-reading text-prose text-muted">Once you have content pieces with a cast and settings, this page shows what they leave out.</p>;
  return (
    <div className="grid grid-cols-1 gap-12">
      <Gap title="Places no story visits" empty="Every place appears in a story.">{none(data.places)}</Gap>
      <Gap title="Characters who never appear" empty="Everyone appears somewhere.">{none(data.characters)}</Gap>
      <Gap title={`Not seen for ${data.quietAfter} releases or more`} empty="Nobody has been gone that long.">{data.characters.filter((r) => r.since !== null && r.since >= data.quietAfter).map((r) => <li key={r.id} className="flex items-center gap-2"><EntryLink entry={r} /><span className="text-muted">{r.since} releases ago</span></li>)}</Gap>
      <Gap title="Eras without a story" empty="Every era has a story, or your calendar is still empty.">{data.eras.map((e) => <li key={e.id}><Link href={`/e/${e.id}`} className="transition-colors hover:text-brass">{e.title}</Link></li>)}</Gap>
      {(data.characters.length > 0 || data.places.length > 0) && <section aria-labelledby="grid">
        <div className="mb-4 flex flex-wrap items-center gap-6"><h2 id="grid" className="font-display text-section font-semibold">Appearances by phase</h2><RadioGroup label="Rows" value={of} onValueChange={(v) => setOf(v as typeof of)} options={[{ value: "characters", label: "Characters" }, { value: "places", label: "Places" }]} className="flex gap-4" /></div>
        <div tabIndex={0} role="group" aria-label="Appearances by phase" className="overflow-x-auto rounded-card border bg-panel shadow-lit"><table className="w-full border-collapse text-ui-sm">
          <thead><tr><th scope="col" className="p-3 text-left font-medium text-muted">{of === "characters" ? "Character" : "Place"}</th>{data.columns.map((c) => <th key={c.id ?? "none"} scope="col" className="p-3 text-center font-medium text-muted">{c.title}</th>)}<th scope="col" className="p-3 text-center font-medium text-muted">All</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t"><th scope="row" className="p-3 text-left font-regular"><EntryLink entry={r} /></th>{r.counts.map((n, i) => <td key={i} className="p-1 text-center"><span className={cx("grid h-8 place-items-center rounded-control", shade(n))}>{n || <span className="text-faint">0</span>}</span></td>)}<td className="p-3 text-center text-muted">{r.total}</td></tr>)}</tbody>
        </table></div>
      </section>}
    </div>
  );
}
