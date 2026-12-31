import { sql, type SQL } from "drizzle-orm";
import { boolean, customType, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { Accent } from "@/components/ui/cx";
import type { Canon, CreditKind, FieldKind, FieldOptions, FlagKind, FlagPlace, LinkOrigin, Snapshot, ViewFilters } from "@/lib/world";
import type { Calendar, Times, WorldDate } from "@/lib/calendar";
import type { Board } from "@/lib/board";
import type { Drawing } from "@/lib/chart";
import type { Cover } from "@/lib/tint";
import type { Doc } from "@/lib/doc";
import type { Look, MapSettings, Orbit, PathLook, PathPoint, RegionShape, Shape, StateLook, Vec, ViewData } from "@/lib/map";
import type { Slot, Work } from "@/lib/work";
import type { BeatKind, CommissionStatus, TaskStatus } from "@/lib/story";
import type { Memory, NoteKind, NoteStatus } from "@/lib/editor";

const id = () => uuid().primaryKey().default(sql`uuid_generate_v4()`);
const time = () => timestamp({ withTimezone: true });
const stamps = () => ({ createdAt: time().notNull().defaultNow(), updatedAt: time().notNull().defaultNow(), deletedAt: time() });
const live = (t: { deletedAt: AnyPgColumn }) => sql`${t.deletedAt} is null`;
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const universes = pgTable("universes", {
  id: id(), name: text().notNull(), calendar: jsonb().$type<Calendar>(),
  /** Which starting types and facts it has been offered. */
  starterVersion: integer().notNull().default(1),
  /** The map's guides and named stops. */
  map: jsonb().$type<MapSettings>(), ...stamps(),
});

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
  /** How pages of this type look on the 3D map, unless they have a look of their own. */
  mapLook: jsonb().$type<Partial<Look>>(),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [uniqueIndex("idx_entry_types_key_unique").on(t.universeId, t.key).where(live(t))]);

export const typeFields = pgTable("type_fields", {
  id: id(),
  typeId: uuid().notNull(),
  /** A stable handle for the few facts the timelines read, whatever the owner calls them. */
  key: text(),
  label: text().notNull(),
  kind: text().$type<FieldKind>().notNull(),
  options: jsonb().$type<FieldOptions>().notNull().default({}),
  secret: boolean().notNull().default(false),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [index("idx_type_fields_type_id").on(t.typeId).where(live(t)), uniqueIndex("idx_type_fields_key_unique").on(t.typeId, t.key).where(sql`${t.key} is not null`)]);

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
  /** When it exists inside the world, and how it changes. */
  times: jsonb().$type<Times>().notNull().default({}),
  canon: text().$type<Canon>().notNull().default("Draft"),
  /** What its workspace is set to, such as a card frame or a checklist. */
  work: jsonb().$type<Work>().notNull().default({}),
  words: integer().notNull().default(0),
  /** What a 2D map is made of. */
  drawing: jsonb().$type<Drawing>(),
  /** What an idea board holds. */
  board: jsonb().$type<Board>(),
  accent: text().$type<Accent>(),
  icon: text(),
  imageId: uuid(),
  /** The wide picture at the top, and the color it gives the page. */
  cover: jsonb().$type<Cover>(),
  /** When its text was last written in, and how far into the text that was. */
  writtenAt: time(),
  stoppedAt: integer(),
  version: integer().notNull().default(1),
  pinnedAt: time(),
  importBatchId: uuid(),
  search: tsvector().generatedAlwaysAs((): SQL => sql`setweight(to_tsvector('english', title || ' ' || join_text(aliases)), 'A') || setweight(to_tsvector('english', summary), 'B') || setweight(to_tsvector('english', body_text), 'C')`),
  ...stamps(),
}, (t) => [
  index("idx_entries_type_id").on(t.typeId).where(live(t)),
  index("idx_entries_updated_at").on(t.universeId, t.updatedAt.desc()).where(live(t)),
  index("idx_entries_written_at").on(t.universeId, t.writtenAt.desc()).where(sql`${t.writtenAt} is not null and ${t.deletedAt} is null`),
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
  /** For beats: what a thread or reveal does in a piece, and where in it. */
  kind: text().$type<BeatKind>(),
  spot: text().notNull().default(""),
  /** For gathered pages: which of the page's lists this is in. */
  slot: text().$type<Slot>(),
  starts: jsonb().$type<WorldDate>(),
  ends: jsonb().$type<WorldDate>(),
  position: integer().notNull().default(0),
  ...stamps(),
}, (t) => [
  index("idx_links_source_id").on(t.sourceId).where(live(t)),
  index("idx_links_target_id").on(t.targetId).where(live(t)),
  uniqueIndex("idx_links_mention_unique").on(t.sourceId, t.targetId).where(sql`${t.origin} = 'mention' and ${t.deletedAt} is null`),
  uniqueIndex("idx_links_field_unique").on(t.sourceId, t.fieldId, t.targetId).where(sql`${t.origin} = 'field' and ${t.deletedAt} is null`),
  uniqueIndex("idx_links_pin_unique").on(t.sourceId, t.targetId).where(sql`${t.origin} = 'pin' and ${t.deletedAt} is null`),
  // Part of one thing at a time.
  uniqueIndex("idx_links_part_unique").on(t.sourceId).where(sql`${t.origin} = 'part' and ${t.deletedAt} is null`),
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

/** How many words were added or cut on a page in a day, by the owner's own clock. */
export const writingDays = pgTable("writing_days", { id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), day: date({ mode: "string" }).notNull(), words: integer().notNull().default(0), createdAt: time().notNull().defaultNow() }, (t) => [
  uniqueIndex("idx_writing_days_unique").on(t.entryId, t.day), index("idx_writing_days_day").on(t.universeId, t.day),
]);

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
  /** The commission it was delivered for. */
  commissionId: uuid(),
  ...stamps(),
}, (t) => [uniqueIndex("idx_assets_entry_id_unique").on(t.entryId), index("idx_assets_creator_id").on(t.creatorId), index("idx_assets_commission_id").on(t.commissionId)]);

export const assetUses = pgTable("asset_uses", {
  id: id(), assetId: uuid().notNull(), entryId: uuid().notNull(), place: text().notNull(), createdAt: time().notNull().defaultNow(),
}, (t) => [uniqueIndex("idx_asset_uses_unique").on(t.assetId, t.entryId, t.place), index("idx_asset_uses_entry_id").on(t.entryId)]);

export const flags = pgTable("flags", {
  id: id(),
  entryId: uuid().notNull(),
  kind: text().$type<FlagKind>().notNull(),
  note: text().notNull().default(""),
  place: text().$type<FlagPlace>().notNull(),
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

export const tasks = pgTable("tasks", {
  id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), title: text().notNull(), dueOn: date({ mode: "string" }),
  /** Whose job it is; empty means the owner's. */
  creatorId: uuid(), status: text().$type<TaskStatus>().notNull().default("todo"), position: integer().notNull().default(0), ...stamps(),
}, (t) => [index("idx_tasks_entry_id").on(t.entryId).where(live(t)), index("idx_tasks_due_on").on(t.universeId, t.dueOn).where(live(t))]);

export const commissions = pgTable("commissions", {
  id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), creatorId: uuid(), ask: text().notNull(),
  /** In the smallest coin, so sums are exact. */
  amount: integer().notNull().default(0), currency: text().notNull().default("USD"), status: text().$type<CommissionStatus>().notNull().default("Briefed"),
  dueOn: date({ mode: "string" }), note: text().notNull().default(""), ...stamps(),
}, (t) => [index("idx_commissions_entry_id").on(t.entryId).where(live(t)), index("idx_commissions_creator_id").on(t.creatorId).where(live(t))]);

/** Where a page sits on the 3D map, and how it looks there. What it is belongs to the page. */
export const mapObjects = pgTable("map_objects", {
  id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), shape: text().$type<Shape>().notNull(),
  /** From the middle of the map, or from the parent when there is one. */
  at: jsonb().$type<Vec>().notNull().default([0, 0, 0]),
  /** What it orbits or is attached to. */
  parentId: uuid(), orbit: jsonb().$type<Orbit>(), look: jsonb().$type<Partial<Look>>().notNull().default({}),
  points: jsonb().$type<PathPoint[]>().notNull().default([]), region: jsonb().$type<RegionShape>(), styleId: uuid(), layers: uuid().array().notNull().default(sql`'{}'::uuid[]`),
  /** Set for overlays, which show only in one saved view. */
  viewId: uuid(),
  /** The look after each of the page's state changes, by the change's id. */
  states: jsonb().$type<Record<string, StateLook>>().notNull().default({}), ...stamps(),
}, (t) => [index("idx_map_objects_universe_id").on(t.universeId).where(live(t)), index("idx_map_objects_entry_id").on(t.entryId), index("idx_map_objects_parent_id").on(t.parentId).where(sql`${t.parentId} is not null`)]);

export const mapStyles = pgTable("map_styles", { id: id(), universeId: uuid().notNull(), name: text().notNull(), look: jsonb().$type<PathLook>().notNull(), position: integer().notNull().default(0), ...stamps() });
export const mapLayers = pgTable("map_layers", { id: id(), universeId: uuid().notNull(), name: text().notNull(), position: integer().notNull().default(0), ...stamps() });
export const mapViews = pgTable("map_views", { id: id(), universeId: uuid().notNull(), name: text().notNull(), data: jsonb().$type<ViewData>().notNull(), position: integer().notNull().default(0), ...stamps() });

/** What the editor pointed out. Settled ones are kept, so the same note doesn't come back. */
export const editorNotes = pgTable("editor_notes", {
  id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), place: text().$type<"text" | "summary">().notNull().default("text"), kind: text().$type<NoteKind>().notNull(),
  quote: text().notNull(), /** The words just before it, to tell two alike apart */ before: text().notNull().default(""), message: text().notNull(), suggestion: text(),
  /** The pages it rests on */ sourceIds: uuid().array().notNull().default(sql`'{}'::uuid[]`), status: text().$type<NoteStatus>().notNull().default("open"), ...stamps(),
}, (t) => [index("idx_editor_notes_entry_id").on(t.entryId).where(live(t))]);

/** What has been read of a page's text: which paragraphs were proofread, and what the scene does. */
export const entryReads = pgTable("entry_reads", {
  id: id(), universeId: uuid().notNull(), entryId: uuid().notNull(), proofread: text().array().notNull().default(sql`'{}'::text[]`),
  memory: jsonb().$type<Memory>(), /** The text the memory was made from */ memoryOf: text().notNull().default(""), createdAt: time().notNull().defaultNow(), updatedAt: time().notNull().defaultNow(),
}, (t) => [uniqueIndex("idx_entry_reads_entry_id_unique").on(t.entryId)]);

/** What each request to Claude cost, and none of what was in it. */
export const assistantUses = pgTable("assistant_uses", {
  id: id(), job: text().notNull(), model: text().notNull(), inputTokens: integer().notNull().default(0), outputTokens: integer().notNull().default(0), cacheReadTokens: integer().notNull().default(0), cacheWriteTokens: integer().notNull().default(0),
  /** In millionths of a dollar */ cost: integer().notNull().default(0), createdAt: time().notNull().defaultNow(),
}, (t) => [index("idx_assistant_uses_created_at").on(t.createdAt)]);
