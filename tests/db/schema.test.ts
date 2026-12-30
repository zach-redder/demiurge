import { getAuthTables } from "better-auth/db";
import { getTableColumns, type Table } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/server/db/schema";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => { t = await freshDatabase(); });
afterAll(() => t.pool.end());

describe("schema", () => {
  it("has every field Better Auth needs", () => {
    for (const [name, table] of Object.entries(getAuthTables({ rateLimit: { storage: "database" } }))) {
      const ours = schema[`${name}s` as keyof typeof schema] as Table;
      expect(Object.keys(getTableColumns(ours)), name).toEqual(expect.arrayContaining(Object.keys(table.fields)));
    }
  });
  it("follows the house rules for column types", async () => {
    const { rows } = await t.pool.query("select table_name, column_name, data_type from information_schema.columns where table_schema = 'public'");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => ["character varying", "timestamp without time zone"].includes(r.data_type) || /[A-Z]/.test(r.column_name))).toEqual([]);
    const keys = await t.pool.query("select conname from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
    expect(keys.rows).toEqual([]);
  });
  it("keeps updated_at current on settings, and one live row per key", async () => {
    const add = () => t.pool.query("insert into app_settings (key, value) values ('demo', '1') returning id");
    await add();
    await expect(add()).rejects.toThrow(/unique/);
    const { rows } = await t.pool.query("update app_settings set value = '2' where key = 'demo' returning updated_at");
    expect(rows[0].updated_at).toBeInstanceOf(Date);
    await t.pool.query("update app_settings set deleted_at = now()");
    await expect(add()).resolves.toBeTruthy();
  });
});
