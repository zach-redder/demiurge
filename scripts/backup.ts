// Backs up the database in DATABASE_URL, or puts a backup into an empty one.
//   npm run backup
//   npm run restore -- path/to/backup.zip
import { createReadStream, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";
import { makeBackup, restoreInto } from "@/server/world/backup";
import { usesBlob } from "@/server/storage";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const [what, file] = process.argv.slice(2);

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL isn't set.");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL }), db = drizzle(pool, { schema, casing: "snake_case" });
  try {
    if (what === "restore") {
      if (!file || !existsSync(file)) throw new Error("Name the zip to restore: npm run restore -- path/to/backup.zip");
      const { pages, files, missing } = await restoreInto(db, async () => Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>);
      console.log(`Restored ${pages} pages and ${files} files into ${new URL(process.env.DATABASE_URL).pathname.slice(1)}.${missing ? ` ${missing} files were already missing from the backup.` : ""} Sign in again to see them.`);
    } else {
      const b = await makeBackup(db);
      console.log(`Backed up ${b.pages} pages and ${b.files} files, and read them back.\n${usesBlob() ? `Blob: backups/${b.name}` : resolve(process.env.FILES_DIR ?? ".local/files", "backups", b.name)}`);
    }
  } finally { await pool.end(); }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
