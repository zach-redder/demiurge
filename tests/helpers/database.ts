import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { assertLocalDatabase } from "@/server/db/local-only";
import * as schema from "@/server/db/schema";

const url = process.env.TEST_DATABASE_URL ?? "postgres://demiurge@127.0.0.1:5440/demiurge_test";

/** An empty, freshly migrated test database. */
export async function freshDatabase() {
  assertLocalDatabase(url);
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("Tests only run on a database whose name ends in _test.");
  const pool = new Pool({ connectionString: url });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  const db = drizzle(pool, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, pool };
}
