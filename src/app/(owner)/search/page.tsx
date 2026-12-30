import type { Metadata } from "next";
import { Suspense } from "react";
import { Opening } from "@/components/shell/opening";
import { Listing, type Search } from "@/components/world/listing";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { SavedViews } from "@/components/world/saved-views";
import { here } from "@/server/world/context";
import { listViews } from "@/server/world/search";

export const metadata: Metadata = { title: "Search" };
async function Views() { const { db, universeId } = await here(); return <SavedViews views={await listViews(db, universeId)} />; }

export default function SearchPage({ searchParams }: { searchParams: Search }) {
  return (
    <main>
      <Opening title="Search" icon="search" seed={19}>Every page in your world, by name, text, tag or link.</Opening>
      <div className="grid max-w-page gap-8 px-4 pb-24 md:px-12"><Suspense><Views /></Suspense><Suspense fallback={<PageSkeleton />}><Listing params={searchParams} path="/search" autoFocus /></Suspense></div>
    </main>
  );
}
