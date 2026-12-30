import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { briefs, getEntry, linksOf, saveEntry, setLinkField, withCurrentTitles, type SaveResult } from "@/server/world/entries";
import { id, save } from "@/server/world/schemas";
import { NotFound } from "@/server/world/universe";

type Context = { params: Promise<{ id: string }> };

/** Enough of a page to preview it, with `?card` its facts and links too, or with `?full` enough to read it. */
export const GET = ownerRoute(async (request: Request, { params }: Context) => {
  const db = getDb(), entryId = id.parse((await params).id), [entry] = await briefs(db, [entryId]);
  if (!entry) throw new NotFound();
  const wants = new URL(request.url).searchParams;
  if (wants.has("card")) return Response.json({ ...entry, fields: (await getEntry(db, entryId))?.fields ?? {}, links: (await linksOf(db, entryId)).map((l) => ({ id: l.id, relation: l.relation, fieldId: l.outgoing ? l.fieldId : null, entry: l.entry })) });
  if (!wants.has("full")) return Response.json(entry);
  const whole = await getEntry(db, entryId);
  return Response.json({ ...entry, version: whole?.version, body: await withCurrentTitles(db, whole?.body ?? null) });
});

/** Autosave. A plain request, so saves never wait behind anything else and can finish while the page closes. */
export const POST = ownerRoute(async (request: Request, { params }: Context) => {
  const db = getDb(), entryId = id.parse((await params).id), { version, patch, links, day } = save.parse(await request.json());
  const result = await db.transaction(async (tx) => {
    let last: SaveResult | null = patch && Object.keys(patch).length ? await saveEntry(tx, entryId, version, patch, "edit", day) : null;
    for (const [fieldId, ids] of Object.entries(links ?? {})) {
      if (last && !last.ok) return last;
      last = await setLinkField(tx, entryId, last?.version ?? version, fieldId, ids);
    }
    return last;
  });
  if (!result) return Response.json({ ok: true, version });
  return Response.json(result, { status: result.ok ? 200 : 409 });
});
