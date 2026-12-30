import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { EntryPage } from "@/components/entry/entry-page";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { entryData } from "@/server/world/page-data";

type Props = { params: Promise<{ id: string }> };
const load = cache(entryData);
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: (await load((await params).id))?.entry.title || "Untitled" });

async function Entry({ params }: Props) {
  const data = await load((await params).id);
  if (!data) notFound();
  return <EntryPage key={data.entry.id} data={data} />;
}
export default function Page(props: Props) { return <Suspense fallback={<PageSkeleton />}><Entry {...props} /></Suspense>; }
