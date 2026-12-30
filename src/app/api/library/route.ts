import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { listAssets } from "@/server/world/assets";
import { getUniverse } from "@/server/world/universe";

export const GET = ownerRoute(async (request: Request) => {
  const db = getDb(), p = new URL(request.url).searchParams;
  return Response.json(await listAssets(db, (await getUniverse(db)).id, { q: p.get("q")?.slice(0, 200) || undefined, kind: p.get("kind") || undefined, credit: p.get("credit") || undefined, limit: 60 }));
});
