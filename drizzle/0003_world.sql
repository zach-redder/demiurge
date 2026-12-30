CREATE TABLE "asset_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"asset_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"place" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"entry_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"path" text,
	"url" text,
	"filename" text DEFAULT '' NOT NULL,
	"mime" text DEFAULT '' NOT NULL,
	"size" integer DEFAULT 0 NOT NULL,
	"width" integer,
	"height" integer,
	"credit" text DEFAULT 'me' NOT NULL,
	"creator_id" uuid,
	"tool" text DEFAULT '' NOT NULL,
	"prompt" text DEFAULT '' NOT NULL,
	"license" text DEFAULT '' NOT NULL,
	"made_on" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"type_id" uuid NOT NULL,
	"title" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body" jsonb,
	"body_text" text DEFAULT '' NOT NULL,
	"fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"author_notes" text DEFAULT '' NOT NULL,
	"canon" text DEFAULT 'Draft' NOT NULL,
	"accent" text,
	"icon" text,
	"image_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"pinned_at" timestamp with time zone,
	"import_batch_id" uuid,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', title || ' ' || join_text(aliases)), 'A') || setweight(to_tsvector('english', summary), 'B') || setweight(to_tsvector('english', body_text), 'C')) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "entry_tags" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"entry_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entry_types" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"plural" text NOT NULL,
	"section" text NOT NULL,
	"group" text NOT NULL,
	"icon" text NOT NULL,
	"accent" text NOT NULL,
	"face" text DEFAULT 'display' NOT NULL,
	"layout" text DEFAULT 'page' NOT NULL,
	"template" jsonb,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"entry_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"place" text NOT NULL,
	"field_id" uuid,
	"quote" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"source" text NOT NULL,
	"entry_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "links" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"relation_type_id" uuid NOT NULL,
	"origin" text NOT NULL,
	"field_id" uuid,
	"contexts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "relation_types" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"inverse" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "revisions" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"entry_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_views" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"filters" jsonb NOT NULL,
	"pinned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "type_fields" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"type_id" uuid NOT NULL,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"secret" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "universes" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_asset_uses_unique" ON "asset_uses" USING btree ("asset_id","entry_id","place");--> statement-breakpoint
CREATE INDEX "idx_asset_uses_entry_id" ON "asset_uses" USING btree ("entry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_assets_entry_id_unique" ON "assets" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "idx_assets_creator_id" ON "assets" USING btree ("creator_id");--> statement-breakpoint
CREATE INDEX "idx_entries_type_id" ON "entries" USING btree ("type_id") WHERE "entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_entries_updated_at" ON "entries" USING btree ("universe_id","updated_at" DESC NULLS LAST) WHERE "entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_entries_deleted" ON "entries" USING btree ("deleted_at") WHERE "entries"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "idx_entries_search" ON "entries" USING gin ("search");--> statement-breakpoint
CREATE INDEX "idx_entries_title_trgm" ON "entries" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_entries_import_batch_id" ON "entries" USING btree ("import_batch_id") WHERE "entries"."import_batch_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_entry_tags_unique" ON "entry_tags" USING btree ("entry_id","tag_id");--> statement-breakpoint
CREATE INDEX "idx_entry_tags_tag_id" ON "entry_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_entry_types_key_unique" ON "entry_types" USING btree ("universe_id","key") WHERE "entry_types"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_flags_entry_id" ON "flags" USING btree ("entry_id") WHERE "flags"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_links_source_id" ON "links" USING btree ("source_id") WHERE "links"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_links_target_id" ON "links" USING btree ("target_id") WHERE "links"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_links_mention_unique" ON "links" USING btree ("source_id","target_id") WHERE "links"."origin" = 'mention' and "links"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_links_field_unique" ON "links" USING btree ("source_id","field_id","target_id") WHERE "links"."origin" = 'field' and "links"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_links_manual_unique" ON "links" USING btree ("source_id","relation_type_id","target_id") WHERE "links"."origin" = 'manual' and "links"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_relation_types_key_unique" ON "relation_types" USING btree ("universe_id","key") WHERE "relation_types"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_revisions_entry_id" ON "revisions" USING btree ("entry_id","version" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "idx_tags_name_unique" ON "tags" USING btree ("universe_id",lower("name")) WHERE "tags"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_type_fields_type_id" ON "type_fields" USING btree ("type_id") WHERE "type_fields"."deleted_at" is null;--> statement-breakpoint
CREATE TRIGGER universes_updated_at BEFORE UPDATE ON "universes" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER entry_types_updated_at BEFORE UPDATE ON "entry_types" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER type_fields_updated_at BEFORE UPDATE ON "type_fields" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER entries_updated_at BEFORE UPDATE ON "entries" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER relation_types_updated_at BEFORE UPDATE ON "relation_types" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER links_updated_at BEFORE UPDATE ON "links" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER tags_updated_at BEFORE UPDATE ON "tags" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER assets_updated_at BEFORE UPDATE ON "assets" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER flags_updated_at BEFORE UPDATE ON "flags" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER saved_views_updated_at BEFORE UPDATE ON "saved_views" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER import_batches_updated_at BEFORE UPDATE ON "import_batches" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
