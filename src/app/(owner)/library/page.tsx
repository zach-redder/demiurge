import type { Metadata } from "next";
import { LibraryGrid } from "@/components/world/library-grid";
import type { Search } from "@/components/world/listing";
import { ToolPage } from "@/components/world/tool-page";
import { listAssets } from "@/server/world/assets";
import { here } from "@/server/world/context";

export const metadata: Metadata = { title: "Media library" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 200) || undefined;
async function Library({ params }: { params: Search }) {
  const p = await params, filters = { q: one(p.q), kind: one(p.kind), credit: one(p.credit) }, { db, universeId } = await here();
  return <LibraryGrid items={await listAssets(db, universeId, filters)} filters={filters} />;
}
export default function LibraryPage({ searchParams }: { searchParams: Search }) { return <ToolPage href="/library"><Library params={searchParams} /></ToolPage>; }
