import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { History } from "@/components/entry/history";
import type { Search } from "@/components/world/listing";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here, notForAnAudience, typesHere } from "@/server/world/context";
import { briefs, getEntry, getRevision, listRevisions, withCurrentTitles } from "@/server/world/entries";
import { id as idSchema } from "@/server/world/schemas";

export const metadata: Metadata = { title: "History" };
type Props = { params: Promise<{ id: string }>; searchParams: Search };

async function Versions({ params, searchParams }: Props) {
  await notForAnAudience();
  const { id } = await params, { v } = await searchParams, { db } = await here();
  if (!idSchema.safeParse(id).success) notFound();
  const entry = await getEntry(db, id);
  if (!entry) notFound();
  const list = await listRevisions(db, id), chosen = list.find((r) => r.id === v) ?? list[0], revision = chosen ? await getRevision(db, chosen.id) : null;
  const shot = revision?.snapshot, fields = (await typesHere()).flatMap((t) => t.fields), names = new Map((await briefs(db, Object.values(shot?.links ?? {}).flat())).map((b) => [b.id, b.title]));
  const facts = shot ? fields.flatMap((f) => { const value = f.id in shot.links ? shot.links[f.id].map((x) => names.get(x) ?? "A page in the trash").join(", ") : shot.fields[f.id]; return value === undefined || value === null || value === "" ? [] : [{ label: f.label, value: value === true ? "Yes" : value === false ? "No" : String(value) }]; }) : [];
  return <History entry={{ id, title: entry.title, version: entry.version }} versions={list} chosen={chosen?.id ?? ""} shown={shot ? { title: shot.title, summary: shot.summary, body: await withCurrentTitles(db, shot.body), authorNotes: shot.authorNotes, facts } : null} />;
}
export default function HistoryPage(props: Props) { return <main><Suspense fallback={<PageSkeleton />}><Versions {...props} /></Suspense></main>; }
