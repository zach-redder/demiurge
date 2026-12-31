import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { EntryPage } from "@/components/entry/entry-page";
import { EntrySkeleton } from "@/components/world/travel";
import { entryData } from "@/server/world/page-data";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ about?: string }> };
const load = cache(entryData);
export const generateMetadata = async ({ params }: Pick<Props, "params">): Promise<Metadata> => ({ title: (await load((await params).id))?.entry.title || "Untitled" });

async function Entry({ params, searchParams }: Props) {
  const data = await load((await params).id);
  if (!data) notFound();
  // An idea board opens as a board. The page behind it holds its text, tags and history.
  if (data.board && (await searchParams).about === undefined) redirect(`/e/${data.entry.id}/board`);
  return <EntryPage key={data.entry.id} data={data} />;
}
export default function Page(props: Props) { return <Suspense fallback={<EntrySkeleton />}><Entry {...props} /></Suspense>; }
