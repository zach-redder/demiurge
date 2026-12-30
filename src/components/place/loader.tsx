"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/feedback";

/** Brings the 3D part along only on pages that show it. */
export const Globe = dynamic(() => import("./globe"), { ssr: false, loading: () => <Skeleton className="h-list" /> });
