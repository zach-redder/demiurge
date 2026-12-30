"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";

export const MapSkeleton = () => <div role="status" aria-label="Loading the map" className="relative h-map overflow-hidden bg-canvas p-4"><Skeleton className="h-control w-menu" /></div>;
/** The 3D part is large and needs a screen, so it's fetched only here. */
export const MapLoader = dynamic(() => import("./viewer").then((m) => m.MapViewer), { ssr: false, loading: MapSkeleton });
