CREATE TABLE "map_layers" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "map_objects" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"shape" text NOT NULL,
	"at" jsonb DEFAULT '[0,0,0]'::jsonb NOT NULL,
	"parent_id" uuid,
	"orbit" jsonb,
	"look" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"region" jsonb,
	"style_id" uuid,
	"layers" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"view_id" uuid,
	"states" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "map_styles" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"look" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "map_views" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"data" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "entry_types" ADD COLUMN "map_look" jsonb;--> statement-breakpoint
ALTER TABLE "universes" ADD COLUMN "map" jsonb;--> statement-breakpoint
CREATE INDEX "idx_map_objects_universe_id" ON "map_objects" USING btree ("universe_id") WHERE "map_objects"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_map_objects_entry_id" ON "map_objects" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "idx_map_objects_parent_id" ON "map_objects" USING btree ("parent_id") WHERE "map_objects"."parent_id" is not null;--> statement-breakpoint
CREATE TRIGGER map_layers_updated_at BEFORE UPDATE ON "map_layers" FOR EACH ROW EXECUTE FUNCTION update_updated_at();--> statement-breakpoint
CREATE TRIGGER map_objects_updated_at BEFORE UPDATE ON "map_objects" FOR EACH ROW EXECUTE FUNCTION update_updated_at();--> statement-breakpoint
CREATE TRIGGER map_styles_updated_at BEFORE UPDATE ON "map_styles" FOR EACH ROW EXECUTE FUNCTION update_updated_at();--> statement-breakpoint
CREATE TRIGGER map_views_updated_at BEFORE UPDATE ON "map_views" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
