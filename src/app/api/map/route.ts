import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { changeMap, loadMap } from "@/server/world/map";
import { change } from "@/server/world/map-schemas";
import { getUniverse } from "@/server/world/universe";

export const GET = ownerRoute(async () => { const db = getDb(); return Response.json(await loadMap(db, (await getUniverse(db)).id)); });

/** One change to the map. A plain request, so it can finish while the page closes. */
export const POST = ownerRoute(async (request: Request) => {
  const db = getDb(), input = change.parse(await request.json());
  await changeMap(db, (await getUniverse(db)).id, input);
  return Response.json({ ok: true });
});
