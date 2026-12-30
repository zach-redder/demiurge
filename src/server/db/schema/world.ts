import { sql, type SQL } from "drizzle-orm";
import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { Accent } from "@/components/ui/cx";
import type { Canon, CreditKind, FieldKind, FieldOptions, FlagKind, LinkOrigin, Snapshot, ViewFilters } from "@/lib/world";
import type { Doc } from "@/lib/doc";

const id = () => uuid().primaryKey().default(sql`uuid_generate_v4()`);
const time = () => timestamp({ withTimezone: true });
const stamps = () => ({ createdAt: time().notNull().defaultNow(), updatedAt: time().notNull().defaultNow(), deletedAt: time() });
const live = (t: { deletedAt: AnyPgColumn }) => sql`${t.deletedAt} is null`;
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const universes = pgTable("universes", { id: id(), name: text().notNull(), ...stamps() });

export const entryTypes = pgTable("entry_types", {
  id: id(),
  universeId: uuid().notNull(),
  /** A stable handle for the few types the tool itself relies on, such as inbox notes. */
  key: text().notNull(),
  name: text().notNull(),
  plural: text().notNull(),
  section: text().notNull(),
  group: text().notNull(),
  icon: text().notNull(),
  accent: text().$type<Accent>().notNull(),
  face: text().$type<"display" | "reading">().notNull().default("display"),
  layout: text().notNull().default("page"),
  template: jsonb().$type<Doc>(),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [uniqueIndex("idx_entry_types_key_unique").on(t.universeId, t.key).where(live(t))]);

export const typeFields = pgTable("type_fields", {
  id: id(),
  typeId: uuid().notNull(),
  label: text().notNull(),
  kind: text().$type<FieldKind>().notNull(),
  options: jsonb().$type<FieldOptions>().notNull().default({}),
  secret: boolean().notNull().default(false),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [index("idx_type_fields_type_id").on(t.typeId).where(live(t))]);

export const entries = pgTable("entries", {
  id: id(),
  universeId: uuid().notNull(),
  typeId: uuid().notNull(),
  title: text().notNull(),
  aliases: text().array().notNull().default(sql`'{}'::text[]`),
  summary: text().notNull().default(""),
  body: jsonb().$type<Doc>(),
  bodyText: text().notNull().default(""),
  fields: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  authorNotes: text().notNull().default(""),
  canon: text().$type<Canon>().notNull().default("Draft"),
  accent: text().$type<Accent>(),
  icon: text(),
  imageId: uuid(),
  version: integer().notNull().default(1),
  pinnedAt: time(),
  importBatchId: uuid(),
  search: tsvector().generatedAlwaysAs((): SQL => sql`setweight(to_tsvector('english', title || ' ' || join_text(aliases)), 'A') || setweight(to_tsvector('english', summary), 'B') || setweight(to_tsvector('english', body_text), 'C')`),
  ...stamps(),
}, (t) => [
  index("idx_entries_type_id").on(t.typeId).where(live(t)),
  index("idx_entries_updated_at").on(t.universeId, t.updatedAt.desc()).where(live(t)),
  index("idx_entries_deleted").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
  index("idx_entries_search").using("gin", t.search),
  index("idx_entries_title_trgm").using("gin", t.title.op("gin_trgm_ops")),
  index("idx_entries_import_batch_id").on(t.importBatchId).where(sql`${t.importBatchId} is not null`),
]);

export const relationTypes = pgTable("relation_types", {
  id: id(),
  universeId: uuid().notNull(),
  key: text(),
  name: text().notNull(),
  inverse: text().notNull(),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [uniqueIndex("idx_relation_types_key_unique").on(t.universeId, t.key).where(live(t))]);

export const links = pgTable("links", {
  id: id(),
  universeId: uuid().notNull(),
  sourceId: uuid().notNull(),
  targetId: uuid().notNull(),
  relationTypeId: uuid().notNull(),
  origin: text().$type<LinkOrigin>().notNull(),
  fieldId: uuid(),
  /** For mentions: each sentence that names the target. */
  contexts: jsonb().$type<string[]>().notNull().default([]),
  note: text().notNull().default(""),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [
  index("idx_links_source_id").on(t.sourceId).where(live(t)),
  index("idx_links_target_id").on(t.targetId).where(live(t)),
  uniqueIndex("idx_links_mention_unique").on(t.sourceId, t.targetId).where(sql`${t.origin} = 'mention' and ${t.deletedAt} is null`),
  uniqueIndex("idx_links_field_unique").on(t.sourceId, t.fieldId, t.targetId).where(sql`${t.origin} = 'field' and ${t.deletedAt} is null`),
  uniqueIndex("idx_links_manual_unique").on(t.sourceId, t.relationTypeId, t.targetId).where(sql`${t.origin} = 'manual' and ${t.deletedAt} is null`),
]);

export const tags = pgTable("tags", { id: id(), universeId: uuid().notNull(), name: text().notNull(), ...stamps() }, (t) => [
  uniqueIndex("idx_tags_name_unique").on(t.universeId, sql`lower(${t.name})`).where(live(t)),
]);
export const entryTags = pgTable("entry_tags", { id: id(), entryId: uuid().notNull(), tagId: uuid().notNull(), createdAt: time().notNull().defaultNow() }, (t) => [
  uniqueIndex("idx_entry_tags_unique").on(t.entryId, t.tagId), index("idx_entry_tags_tag_id").on(t.tagId),
]);

export const revisions = pgTable("revisions", {
  id: id(),
  entryId: uuid().notNull(),
  version: integer().notNull(),
  snapshot: jsonb().$type<Snapshot>().notNull(),
  reason: text().$type<"created" | "edit" | "restore" | "merge" | "import">().notNull(),
  createdAt: time().notNull().defaultNow(),
}, (t) => [index("idx_revisions_entry_id").on(t.entryId, t.version.desc())]);

export const assets = pgTable("assets", {
  id: id(),
  /** Every file is an entry too, so it has tags, links and a page of its own. */
  entryId: uuid().notNull(),
  kind: text().$type<"image" | "audio" | "video">().notNull(),
  /** Where the file sits in storage; empty for linked video. */
  path: text(),
  url: text(),
  filename: text().notNull().default(""),
  mime: text().notNull().default(""),
  size: integer().notNull().default(0),
  width: integer(),
  height: integer(),
  credit: text().$type<CreditKind>().notNull().default("me"),
  creatorId: uuid(),
  tool: text().notNull().default(""),
  prompt: text().notNull().default(""),
  license: text().notNull().default(""),
  madeOn: text().notNull().default(""),
  ...stamps(),
}, (t) => [uniqueIndex("idx_assets_entry_id_unique").on(t.entryId), index("idx_assets_creator_id").on(t.creatorId)]);

export const assetUses = pgTable("asset_uses", {
  id: id(), assetId: uuid().notNull(), entryId: uuid().notNull(), place: text().notNull(), createdAt: time().notNull().defaultNow(),
}, (t) => [uniqueIndex("idx_asset_uses_unique").on(t.assetId, t.entryId, t.place), index("idx_asset_uses_entry_id").on(t.entryId)]);

export const flags = pgTable("flags", {
  id: id(),
  entryId: uuid().notNull(),
  kind: text().$type<FlagKind>().notNull(),
  note: text().notNull().default(""),
  place: text().$type<"text" | "field" | "entry">().notNull(),
  fieldId: uuid(),
  quote: text().notNull().default(""),
  ...stamps(),
}, (t) => [index("idx_flags_entry_id").on(t.entryId).where(live(t))]);

export const savedViews = pgTable("saved_views", {
  id: id(),
  universeId: uuid().notNull(),
  name: text().notNull(),
  filters: jsonb().$type<ViewFilters>().notNull(),
  pinnedAt: time(),
  ...stamps(),
});

export const importBatches = pgTable("import_batches", {
  id: id(), universeId: uuid().notNull(), source: text().notNull(), entryCount: integer().notNull().default(0), ...stamps(),
});
