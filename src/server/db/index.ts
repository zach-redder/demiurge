import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/server/env";
import { presentingPool } from "./presenting";
import * as schema from "./schema";

const connect = () => drizzle(new Pool({ connectionString: env.databaseUrl, max: 10 }), { schema, casing: "snake_case" });
const connectPresenting = () => drizzle(presentingPool(env.directDatabaseUrl), { schema, casing: "snake_case" });
export type Database = ReturnType<typeof connect>;

// Kept on globalThis so reloading code in development doesn't open new connections.
const held = globalThis as { demiurgeDb?: Database; demiurgePresentingDb?: Database; demiurgePresenting?: AsyncLocalStorage<boolean> };
const mode = (held.demiurgePresenting ??= new AsyncLocalStorage<boolean>());

/** Runs a request in or out of presentation mode. */
export const asPresenting = <T>(on: boolean, run: () => T): T => mode.run(on, run);
export const isPresenting = () => mode.getStore() === true;

/** Everything, secrets included. For signing in and for keeping count; pages and routes use getDb. */
export const getWholeDb = () => (held.demiurgeDb ??= connect());
/** Reads through the views that leave secrets out, and can't write at all. */
export const getPresentingDb = () => (held.demiurgePresentingDb ??= connectPresenting());
export const getDb = () => (isPresenting() ? getPresentingDb() : getWholeDb());
