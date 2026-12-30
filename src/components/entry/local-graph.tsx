"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/feedback";
import { RadioGroup } from "@/components/ui/inputs";
import { Graph } from "@/components/world/graph";
import { call } from "@/lib/api";
import type { GraphData } from "@/server/world/search";

/** This page and its neighbours. `stamp` changes when its links do. */
export function LocalGraph({ id, title, stamp }: { id: string; title: string; stamp: string }) {
  const [depth, setDepth] = useState("1"), [data, setData] = useState<GraphData | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    call<GraphData>(`/api/graph?center=${id}&depth=${depth}`, { signal: stop.signal }).then((d) => { setData(d); setFailed(false); }).catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [id, depth, stamp]);
  return (
    <section aria-labelledby="nearby">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="nearby" className="font-display text-section font-semibold">Nearby</h2>
        <RadioGroup label="How far to look" value={depth} onValueChange={setDepth} className="flex gap-4" options={[{ value: "1", label: "One step" }, { value: "2", label: "Two steps" }]} />
      </div>
      <div className="mt-3 h-list overflow-hidden rounded-card border bg-panel shadow-lit">
        {failed ? <p className="p-4 text-ui-sm text-muted">The graph didn’t load. Reload the page to try again.</p> : data ? <Graph data={data} center={id} label={`Pages near ${title}: ${data.nodes.filter((n) => n.id !== id).map((n) => n.title).slice(0, 20).join(", ")}`} className="h-list" /> : <Skeleton className="h-list" />}
      </div>
    </section>
  );
}
