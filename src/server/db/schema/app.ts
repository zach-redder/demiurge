import { sql } from "drizzle-orm";
import { jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const appSettings = pgTable("app_settings", {
  id: uuid().primaryKey().default(sql`uuid_generate_v4()`),
  key: text().notNull(),
  value: jsonb().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }),
  deletedAt: timestamp({ withTimezone: true }),
}, (t) => [uniqueIndex("idx_app_settings_key_unique").on(t.key).where(sql`${t.deletedAt} is null`)]);
