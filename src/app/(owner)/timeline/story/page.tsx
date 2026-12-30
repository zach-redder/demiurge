import type { Metadata } from "next";
import { Suspense } from "react";
import { ChronologyView } from "@/components/timeline/chronology";
import type { Search } from "@/components/world/listing";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { chronology, laneTypes, type LaneKind } from "@/server/world/stories";

export const metadata: Metadata = { title: "Story chronology" };
async function Loaded({ searchParams }: { searchParams: Search }) {
  const { lanes } = await searchParams, by = typeof lanes === "string" && Object.hasOwn(laneTypes, lanes) ? (lanes as LaneKind) : null, { db, universeId } = await here();
  return <ChronologyView data={await chronology(db, universeId, by)} by={by} />;
}
export default function ChronologyPage({ searchParams }: { searchParams: Search }) { return <Suspense fallback={<div className="p-4 md:p-12"><PageSkeleton /></div>}><Loaded searchParams={searchParams} /></Suspense>; }
