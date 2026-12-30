import type { Metadata } from "next";
import { Suspense } from "react";
import { Audience } from "@/components/timeline/audience";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { storyData } from "@/server/world/stories";

export const metadata: Metadata = { title: "What the audience knows" };
async function Loaded() { const { db, universeId } = await here(), { pieces, reveals } = await storyData(db, universeId); return <Audience pieces={pieces} reveals={reveals} />; }
export default function AudiencePage() { return <div className="max-w-page px-4 pb-24 pt-8 md:px-12"><Suspense fallback={<PageSkeleton />}><Loaded /></Suspense></div>; }
