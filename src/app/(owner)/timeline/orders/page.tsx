import type { Metadata } from "next";
import { Suspense } from "react";
import { BothOrders } from "@/components/timeline/orders";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { storyData } from "@/server/world/stories";

export const metadata: Metadata = { title: "Both orders" };
async function Loaded() { const { db, universeId } = await here(), { pieces, calendar } = await storyData(db, universeId); return <BothOrders pieces={pieces} calendar={calendar} />; }
export default function OrdersPage() { return <div className="max-w-page px-4 pb-24 pt-8 md:px-12"><Suspense fallback={<PageSkeleton />}><Loaded /></Suspense></div>; }
