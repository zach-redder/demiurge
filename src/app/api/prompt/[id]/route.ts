import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { getEntry } from "@/server/world/entries";
import { lookOf } from "@/server/world/look";
import { id } from "@/server/world/schemas";
import { getUniverse, NotFound } from "@/server/world/universe";

/** What a prompt about this page is made from: its reference sheet and the world's style guide. */
export const GET = ownerRoute(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const db = getDb(), entryId = id.parse((await params).id);
  if (!(await getEntry(db, entryId))) throw new NotFound();
  return Response.json(await lookOf(db, (await getUniverse(db)).id, entryId));
});
