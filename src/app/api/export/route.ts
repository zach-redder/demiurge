import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { exportFiles, zipStream } from "@/server/world/export";

/** Everything, as one zip. */
export const GET = ownerRoute(async () => new Response(zipStream(await exportFiles(getDb())), {
  headers: { "content-type": "application/zip", "cache-control": "no-store", "content-disposition": `attachment; filename="demiurge-${new Date().toISOString().slice(0, 10)}.zip"` },
}));
