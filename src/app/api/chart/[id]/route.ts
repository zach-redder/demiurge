import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { chartOf } from "@/server/world/chart";
import { id } from "@/server/world/schemas";

/** One 2D map with the pages its pins stand for. */
export const GET = ownerRoute(async (_: Request, { params }: { params: Promise<{ id: string }> }) => Response.json(await chartOf(getDb(), id.parse((await params).id))));
