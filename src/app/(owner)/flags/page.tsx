import type { Metadata } from "next";
import { FlagsBoard } from "@/components/world/flags-board";
import type { Search } from "@/components/world/listing";
import { ToolPage } from "@/components/world/tool-page";
import { here } from "@/server/world/context";
import { listFlags } from "@/server/world/flags";

export const metadata: Metadata = { title: "Flags" };
async function Flags({ params }: { params: Search }) {
  const p = await params, { db, universeId } = await here(), kind = typeof p.kind === "string" ? p.kind : undefined, section = typeof p.section === "string" ? p.section : undefined;
  return <FlagsBoard flags={await listFlags(db, universeId, { kind, section })} kind={kind} section={section} />;
}
export default function FlagsPage({ searchParams }: { searchParams: Search }) { return <ToolPage href="/flags"><Flags params={searchParams} /></ToolPage>; }
