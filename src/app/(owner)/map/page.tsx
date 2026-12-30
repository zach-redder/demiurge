import type { Metadata } from "next";
import { Suspense } from "react";
import { MapLoader, MapSkeleton } from "@/components/map/loader";
import { here } from "@/server/world/context";
import { loadMap } from "@/server/world/map";

export const metadata: Metadata = { title: "Map" };
type Props = { searchParams: Promise<{ e?: string | string[]; v?: string | string[] }> };
async function Loaded({ searchParams }: Props) {
  const { db, universeId } = await here(), { e, v } = await searchParams;
  return <MapLoader data={await loadMap(db, universeId)} goTo={typeof e === "string" ? e : null} view={typeof v === "string" ? v : null} />;
}
export default function MapPage(props: Props) { return <main><h1 className="sr-only">Map</h1><Suspense fallback={<MapSkeleton />}><Loaded {...props} /></Suspense></main>; }
