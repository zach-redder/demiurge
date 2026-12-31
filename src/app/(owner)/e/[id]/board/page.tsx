import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { BoardLoader, BoardSkeleton } from "@/components/board/loader";
import { boardOf } from "@/server/world/board";
import { here, presentingHere, typesHere } from "@/server/world/context";
import { getEntry } from "@/server/world/entries";
import { id as idSchema } from "@/server/world/schemas";

type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => {
  if (!idSchema.safeParse(id).success) return null;
  const { db } = await here(), entry = await getEntry(db, id);
  return entry ? { typeId: entry.typeId, board: await boardOf(db, id) } : null;
});
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: (await load((await params).id))?.board.title || "Untitled board" });

async function Loaded({ params }: Props) {
  const { id } = await params, found = await load(id);
  if (!found || (await presentingHere())) notFound();
  if ((await typesHere()).find((t) => t.id === found.typeId)?.layout !== "board" && !found.board.board) redirect(`/e/${id}`);
  return <BoardLoader key={id} data={found.board} />;
}
export default function Page(props: Props) { return <Suspense fallback={<BoardSkeleton />}><Loaded {...props} /></Suspense>; }
