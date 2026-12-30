// Fills a local database with made-up sample data. Refuses to run anywhere else.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { assertLocalDatabase } from "@/server/db/local-only";
import * as schema from "@/server/db/schema";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
assertLocalDatabase(process.env.DATABASE_URL);

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  await db.insert(schema.users).values({ name: "Sample owner", email: process.env.OWNER_EMAIL ?? "owner@example.com", emailVerified: true }).onConflictDoNothing();
  await db.insert(schema.appSettings).values({ key: "sample_data", value: true }).onConflictDoNothing();
  await pool.end();
  console.log("Sample data is in place.");
}
main().catch((e) => { console.error(e); process.exit(1); });
