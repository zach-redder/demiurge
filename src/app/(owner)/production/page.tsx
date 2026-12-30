import type { Metadata } from "next";
import { ProductionBoard } from "@/components/story/production";
import { ToolPage } from "@/components/world/tool-page";
import { here } from "@/server/world/context";
import { productionOf } from "@/server/world/production";

export const metadata: Metadata = { title: "Production" };
async function Loaded() { const { db, universeId } = await here(); return <ProductionBoard data={await productionOf(db, universeId)} />; }
export default function ProductionPage() { return <ToolPage href="/production"><Loaded /></ToolPage>; }
