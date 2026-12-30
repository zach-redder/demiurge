import type { Metadata } from "next";
import { Suspense } from "react";
import { GraphExplorer } from "@/components/world/graph-explorer";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { graph } from "@/server/world/search";

export const metadata: Metadata = { title: "Graph" };
async function Whole() { const { db, universeId } = await here(); return <GraphExplorer data={await graph(db, universeId)} />; }
export default function GraphPage() { return <main><h1 className="sr-only">Graph</h1><Suspense fallback={<PageSkeleton />}><Whole /></Suspense></main>; }
