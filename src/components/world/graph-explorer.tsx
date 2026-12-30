"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, SearchInput } from "@/components/ui/inputs";
import type { GraphData } from "@/server/world/search";
import { useWorld } from "./context";
import { MultiPick } from "./filter-bar";
import { Graph } from "./graph";

export function GraphExplorer({ data }: { data: GraphData }) {
  const { types, relations } = useWorld(), [q, setQ] = useState(""), [type, setType] = useState<string[]>([]), [relation, setRelation] = useState<string[]>([]), [alone, setAlone] = useState(true);
  const shown = useMemo<GraphData>(() => {
    let nodes = data.nodes.filter((n) => !type.length || type.includes(n.typeId));
    const there = new Set(nodes.map((n) => n.id)), edges = data.edges.filter((e) => there.has(e.source) && there.has(e.target) && (!relation.length || relation.includes(e.relationId))), degree = new Map<string, number>();
    for (const e of edges) for (const id of [e.source, e.target]) degree.set(id, (degree.get(id) ?? 0) + 1);
    if (!alone) nodes = nodes.filter((n) => degree.has(n.id));
    return { nodes: nodes.map((n) => ({ ...n, degree: degree.get(n.id) ?? 0 })), edges };
  }, [data, type, relation, alone]);
  const used = new Set(data.nodes.map((n) => n.typeId)), usedRelations = new Set(data.edges.map((e) => e.relationId));
  if (!data.nodes.length) return <div className="max-w-page p-4 md:p-12"><EmptyState icon="graph" title="No pages to draw yet">Every page becomes a point of light here, and every link a line between two of them.</EmptyState></div>;
  return (
    <div className="grid">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 md:px-6">
        <div className="w-menu"><SearchInput aria-label="Find in the graph" placeholder="Find a page" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <MultiPick label="Type" options={types.filter((t) => used.has(t.id)).map((t) => ({ value: t.id, label: t.name }))} values={type} onChange={setType} />
        <MultiPick label="Relation" options={relations.filter((r) => usedRelations.has(r.id)).map((r) => ({ value: r.id, label: r.name }))} values={relation} onChange={setRelation} />
        <Checkbox label="Unlinked pages" checked={alone} onCheckedChange={(v) => setAlone(v === true)} />
        <p role="status" className="ml-auto text-ui-xs text-muted">{shown.nodes.length} {shown.nodes.length === 1 ? "page" : "pages"}, {shown.edges.length} {shown.edges.length === 1 ? "link" : "links"}</p>
      </div>
      <Graph data={shown} find={q} label={`A web of ${shown.nodes.length} pages and ${shown.edges.length} links. The same pages are listed below.`} className="h-graph" />
      <details className="border-t px-4 py-3 text-ui-sm md:px-6"><summary className="cursor-pointer text-muted">The same pages as a list</summary><ul className="mt-3 columns-2 gap-4 md:columns-3">{shown.nodes.map((n) => <li key={n.id}><Link href={`/e/${n.id}`} className="transition-colors hover:text-brass">{n.title || "Untitled"}</Link> <span className="text-faint">{n.degree}</span></li>)}</ul></details>
    </div>
  );
}
