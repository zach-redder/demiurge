CREATE TABLE "commissions" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"creator_id" uuid,
	"ask" text NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" text DEFAULT 'Briefed' NOT NULL,
	"due_on" date,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"title" text NOT NULL,
	"due_on" date,
	"creator_id" uuid,
	"status" text DEFAULT 'todo' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "commission_id" uuid;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "times" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "spot" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "starts" jsonb;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "ends" jsonb;--> statement-breakpoint
ALTER TABLE "type_fields" ADD COLUMN "key" text;--> statement-breakpoint
ALTER TABLE "universes" ADD COLUMN "calendar" jsonb;--> statement-breakpoint
ALTER TABLE "universes" ADD COLUMN "starter_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_commissions_entry_id" ON "commissions" USING btree ("entry_id") WHERE "commissions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_commissions_creator_id" ON "commissions" USING btree ("creator_id") WHERE "commissions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_tasks_entry_id" ON "tasks" USING btree ("entry_id") WHERE "tasks"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_tasks_due_on" ON "tasks" USING btree ("universe_id","due_on") WHERE "tasks"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_assets_commission_id" ON "assets" USING btree ("commission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_type_fields_key_unique" ON "type_fields" USING btree ("type_id","key") WHERE "type_fields"."key" is not null;--> statement-breakpoint
CREATE TRIGGER tasks_updated_at BEFORE UPDATE ON "tasks" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
--> statement-breakpoint
CREATE TRIGGER commissions_updated_at BEFORE UPDATE ON "commissions" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
