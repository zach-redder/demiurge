// Fills a local database with made-up sample data. Refuses to run anywhere else.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { assertLocalDatabase } from "@/server/db/local-only";
import * as schema from "@/server/db/schema";
import { insertSampleWorld } from "./sample";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
assertLocalDatabase(process.env.DATABASE_URL);

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  await db.insert(schema.users).values({ name: "Sample owner", email: process.env.OWNER_EMAIL ?? "owner@example.com", emailVerified: true }).onConflictDoNothing();
  // Only into an empty world, so running it twice adds nothing and it never lands among real pages.
  const [page] = await db.select({ id: schema.entries.id }).from(schema.entries).limit(1);
  const made = page ? 0 : await insertSampleWorld(db);
  await db.insert(schema.appSettings).values({ key: "sample_data", value: true }).onConflictDoNothing();
  await pool.end();
  console.log(made ? `Added ${made} made-up sample pages.` : "There are pages already, so no sample pages were added.");
}
main().catch((e) => { console.error(e); process.exit(1); });
