import type { Metadata } from "next";
import { ToolPage } from "@/components/world/tool-page";
import { TrashList } from "@/components/world/trash-list";
import { here } from "@/server/world/context";
import { listTrash, TRASH_DAYS } from "@/server/world/entries";

export const metadata: Metadata = { title: "Trash" };
async function Trash() { const { db, universeId } = await here(); return <TrashList items={await listTrash(db, universeId)} days={TRASH_DAYS} />; }
export default function TrashPage() { return <ToolPage href="/trash"><Trash /></ToolPage>; }
