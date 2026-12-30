import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/server/env";
import * as schema from "./schema";

const connect = () => drizzle(new Pool({ connectionString: env.databaseUrl, max: 10 }), { schema, casing: "snake_case" });
export type Database = ReturnType<typeof connect>;

// Kept on globalThis so reloading code in development doesn't open new connections.
const held = globalThis as { demiurgeDb?: Database };
export const getDb = () => (held.demiurgeDb ??= connect());
