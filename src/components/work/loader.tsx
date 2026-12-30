"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";

export const WorkSkeleton = () => <main><div role="status" aria-label="Loading the workspace" className="flex gap-8 p-6"><Skeleton className="h-list w-sidebar max-md:hidden" /><div className="grid grow content-start gap-3"><Skeleton className="h-control w-menu" /><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-1/2" /></div></div></main>;
/** Work kept on this computer decides what's shown first, so this only runs in the browser. */
export const WorkLoader = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false, loading: WorkSkeleton });
