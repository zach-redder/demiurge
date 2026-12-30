import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { WorkLoader, WorkSkeleton } from "@/components/work/loader";
import { hasLook } from "@/lib/work";
import { here, typesHere } from "@/server/world/context";
import { around } from "@/server/world/parts";
import { id as idSchema } from "@/server/world/schemas";
import { NotFound } from "@/server/world/universe";
import { loadWork } from "@/server/world/work";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const load = cache(async (id: string) => {
  if (!idSchema.safeParse(id).success) return null;
  const { db, universeId } = await here();
  try { return await loadWork(db, universeId, id); } catch (e) { if (e instanceof NotFound) return null; throw e; }
});
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => { const id = (await params).id, title = (await load(id))?.parts.find((p) => p.id === id)?.title; return { title: title || "Untitled" }; };

async function Loaded({ params, searchParams }: Props) {
  const { id } = await params, q = await searchParams, data = await load(id);
  if (!data) notFound();
  // A part opens inside the piece it belongs to.
  const { db } = await here(), outside = await around(db, id);
  if (outside.length) redirect(`/e/${outside.at(-1)}/work?part=${id}`);
  const root = data.parts.find((p) => p.id === id)!;
  const type = (await typesHere()).find((t) => t.id === root.typeId);
  if (type?.key !== "piece" && !hasLook(type)) redirect(`/e/${id}`);
  return <WorkLoader key={id} data={data} start={{ view: one(q.view), part: one(q.part) }} />;
}
export default function WorkPage(props: Props) { return <Suspense fallback={<WorkSkeleton />}><Loaded {...props} /></Suspense>; }
