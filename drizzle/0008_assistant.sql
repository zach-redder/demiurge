CREATE TABLE "assistant_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"job" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"cost" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "editor_notes" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"place" text DEFAULT 'text' NOT NULL,
	"kind" text NOT NULL,
	"quote" text NOT NULL,
	"before" text DEFAULT '' NOT NULL,
	"message" text NOT NULL,
	"suggestion" text,
	"source_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "entry_reads" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"proofread" text[] DEFAULT '{}'::text[] NOT NULL,
	"memory" jsonb,
	"memory_of" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_assistant_uses_created_at" ON "assistant_uses" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_editor_notes_entry_id" ON "editor_notes" USING btree ("entry_id") WHERE "editor_notes"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_entry_reads_entry_id_unique" ON "entry_reads" USING btree ("entry_id");--> statement-breakpoint
CREATE TRIGGER editor_notes_updated_at BEFORE UPDATE ON "editor_notes" FOR EACH ROW EXECUTE FUNCTION update_updated_at();--> statement-breakpoint
CREATE TRIGGER entry_reads_updated_at BEFORE UPDATE ON "entry_reads" FOR EACH ROW EXECUTE FUNCTION update_updated_at();
