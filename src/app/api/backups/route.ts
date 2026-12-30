import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { usesBlob } from "@/server/storage";
import { lastBackup, listBackups, makeBackup } from "@/server/world/backup";

export const GET = ownerRoute(async () => Response.json({ backups: await listBackups(), last: await lastBackup(getDb()), nightly: usesBlob() }));
/** Makes one now. */
export const POST = ownerRoute(async () => Response.json(await makeBackup(getDb())));
