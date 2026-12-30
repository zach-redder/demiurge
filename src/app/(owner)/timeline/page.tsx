import type { Metadata } from "next";
import { Suspense } from "react";
import { Slate } from "@/components/timeline/slate";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { storyData } from "@/server/world/stories";

export const metadata: Metadata = { title: "Release slate" };
async function Loaded() { const { db, universeId } = await here(); return <Slate data={await storyData(db, universeId)} />; }
export default function SlatePage() { return <Suspense fallback={<div className="p-4 md:p-12"><PageSkeleton /></div>}><Loaded /></Suspense>; }
