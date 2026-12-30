import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { getEntry, withCurrentTitles } from "@/server/world/entries";
import { id } from "@/server/world/schemas";
import { getUniverse, NotFound } from "@/server/world/universe";
import { changeWork, loadWork, workTexts } from "@/server/world/work";
import { workChange } from "@/server/world/work-schemas";

type Context = { params: Promise<{ id: string }> };

/** A piece and everything in it. With `?text`, one part's text; with `?texts`, the text of every part. */
export const GET = ownerRoute(async (request: Request, { params }: Context) => {
  const db = getDb(), entryId = id.parse((await params).id), wants = new URL(request.url).searchParams;
  if (wants.has("text")) {
    const entry = await getEntry(db, entryId);
    if (!entry) throw new NotFound();
    return Response.json({ version: entry.version, body: await withCurrentTitles(db, entry.body) });
  }
  if (wants.has("texts")) return Response.json(await workTexts(db, entryId));
  return Response.json(await loadWork(db, (await getUniverse(db)).id, entryId));
});

/** One change to how a piece is put together. A plain request, so it can finish while the page closes. */
export const POST = ownerRoute(async (request: Request, { params }: Context) => {
  const db = getDb(); id.parse((await params).id);
  await changeWork(db, (await getUniverse(db)).id, workChange.parse(await request.json()));
  return Response.json({ ok: true });
});
