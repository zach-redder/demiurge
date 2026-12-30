import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BriefSheet } from "@/components/story/brief-sheet";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { here } from "@/server/world/context";
import { briefOf } from "@/server/world/insights";
import { id as idSchema } from "@/server/world/schemas";
import { NotFound } from "@/server/world/universe";

export const metadata: Metadata = { title: "Brief" };
type Props = { params: Promise<{ id: string }> };
async function Loaded({ params }: Props) {
  const { id } = await params, { db, universeId } = await here();
  if (!idSchema.safeParse(id).success) notFound();
  const brief = await briefOf(db, universeId, id).catch((e) => { if (e instanceof NotFound) notFound(); throw e; });
  return <BriefSheet id={id} brief={brief} />;
}
export default function BriefPage(props: Props) { return <main><Suspense fallback={<PageSkeleton />}><Loaded {...props} /></Suspense></main>; }
