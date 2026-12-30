import type { Metadata } from "next";
import { CoverageView } from "@/components/story/coverage";
import { ToolPage } from "@/components/world/tool-page";
import { here } from "@/server/world/context";
import { coverage } from "@/server/world/insights";

export const metadata: Metadata = { title: "Coverage" };
async function Loaded() { const { db, universeId } = await here(); return <CoverageView data={await coverage(db, universeId)} />; }
export default function CoveragePage() { return <ToolPage href="/coverage"><Loaded /></ToolPage>; }
