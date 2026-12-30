import { handleSchedule } from "@vercel/schedules";
import { getWholeDb } from "@/server/db";
import { makeBackup } from "@/server/world/backup";

/** Runs every night. On Vercel it has no public address (see vercel.json); anywhere else the proxy asks for the owner first. */
export const POST = handleSchedule(async () => { await makeBackup(getWholeDb()); });
