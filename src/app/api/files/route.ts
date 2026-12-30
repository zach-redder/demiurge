import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { BadFile, createAsset } from "@/server/world/assets";
import { getUniverse } from "@/server/world/universe";

/** Adds one picture or sound to the library. */
export const POST = ownerRoute(async (request: Request) => {
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new BadFile("Choose a file first.");
  const db = getDb(), asset = await createAsset(db, (await getUniverse(db)).id, { name: file.name, data: new Uint8Array(await file.arrayBuffer()) });
  return Response.json({ id: asset.id, entryId: asset.entryId, kind: asset.kind, width: asset.width, height: asset.height }, { status: 201 });
});
