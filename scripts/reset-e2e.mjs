// Empties the browser tests' own database, so each run starts the same. It can't be pointed at any other.
import { rmSync } from "node:fs";
import pg from "pg";

const client = new pg.Client({ connectionString: "postgres://demiurge@127.0.0.1:5440/demiurge_e2e" });
await client.connect();
await client.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; drop schema if exists presenting cascade; create schema public");
await client.end();
rmSync(".local/e2e-files", { recursive: true, force: true });
