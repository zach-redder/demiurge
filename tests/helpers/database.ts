import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { assertLocalDatabase } from "@/server/db/local-only";
import * as schema from "@/server/db/schema";

const url = process.env.TEST_DATABASE_URL ?? "postgres://demiurge@127.0.0.1:5440/demiurge_test";

/** An empty, freshly migrated test database. Each worker (and each `extra`) gets its own, so test files can run side by side. */
export async function freshDatabase(extra = "") {
  assertLocalDatabase(url);
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("Tests only run on a database whose name ends in _test.");
  const own = new URL(url), name = `${own.pathname.slice(1)}_${Number(process.env.VITEST_POOL_ID ?? 1)}${extra.replace(/[^a-z]/g, "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  try {
    if (!(await admin.query("select 1 from pg_database where datname = $1", [name])).rowCount) await admin.query(`create database "${name}"`);
  } finally { await admin.end(); }
  own.pathname = `/${name}`;
  const pool = new Pool({ connectionString: own.href, max: 6 });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; drop schema if exists presenting cascade; create schema public");
  const db = drizzle(pool, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, pool };
}
