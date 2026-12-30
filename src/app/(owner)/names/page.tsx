import type { Metadata } from "next";
import { NamesTool } from "@/components/world/names-tool";
import { ToolPage } from "@/components/world/tool-page";
import { here, typesHere } from "@/server/world/context";
import { searchEntries } from "@/server/world/search";

export const metadata: Metadata = { title: "Names" };
async function Loaded({ search }: { search: PageProps<"/names">["searchParams"] }) {
  const [{ db, universeId }, types, q] = await Promise.all([here(), typesHere(), search]), language = types.find((t) => t.key === "language"), found = language ? (await searchEntries(db, universeId, { type: [language.id], sort: "title", limit: 200 })).items : [];
  return <NamesTool languages={found.map((l) => ({ id: l.id, title: l.title }))} start={{ type: typeof q.type === "string" ? q.type : null, language: typeof q.language === "string" ? q.language : null }} />;
}
export default function NamesPage({ searchParams }: PageProps<"/names">) { return <ToolPage href="/names"><Loaded search={searchParams} /></ToolPage>; }
