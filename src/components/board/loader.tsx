"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";

export const BoardSkeleton = () => <main><div role="status" aria-label="Loading the board" className="h-map p-3"><Skeleton className="size-full" /></div></main>;
/** Work kept on this computer decides what's shown first, so this only runs in the browser. */
export const BoardLoader = dynamic(() => import("./editor").then((m) => m.BoardEditor), { ssr: false, loading: BoardSkeleton });
