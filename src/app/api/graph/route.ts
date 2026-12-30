import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { id } from "@/server/world/schemas";
import { graph } from "@/server/world/search";
import { getUniverse } from "@/server/world/universe";

export const GET = ownerRoute(async (request: Request) => {
  const db = getDb(), p = new URL(request.url).searchParams, center = p.get("center");
  return Response.json(await graph(db, (await getUniverse(db)).id, center ? id.parse(center) : undefined, p.get("depth") === "2" ? 2 : 1));
});
