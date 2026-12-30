import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { ChartLoader, ChartSkeleton } from "@/components/chart/loader";
import { chartOf } from "@/server/world/chart";
import { here, presentingHere, typesHere } from "@/server/world/context";
import { getEntry } from "@/server/world/entries";
import { id as idSchema } from "@/server/world/schemas";

type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => {
  if (!idSchema.safeParse(id).success) return null;
  const { db } = await here(), entry = await getEntry(db, id);
  return entry ? { typeId: entry.typeId, chart: await chartOf(db, id) } : null;
});
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: `Edit ${(await load((await params).id))?.chart.title || "Untitled"}` });

async function Loaded({ params }: Props) {
  const { id } = await params, found = await load(id);
  if (!found) notFound();
  if (await presentingHere()) redirect(`/e/${id}`);
  if ((await typesHere()).find((t) => t.id === found.typeId)?.layout !== "chart" && !found.chart.drawing) redirect(`/e/${id}`);
  return <ChartLoader key={id} data={found.chart} />;
}
export default function Page(props: Props) { return <Suspense fallback={<ChartSkeleton />}><Loaded {...props} /></Suspense>; }
