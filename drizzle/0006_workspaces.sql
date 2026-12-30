CREATE TABLE "writing_days" (
	"id" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"universe_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"day" date NOT NULL,
	"words" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "work" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "words" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "slot" text;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_writing_days_unique" ON "writing_days" USING btree ("entry_id","day");--> statement-breakpoint
CREATE INDEX "idx_writing_days_day" ON "writing_days" USING btree ("universe_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_links_part_unique" ON "links" USING btree ("source_id") WHERE "links"."origin" = 'part' and "links"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "entries" DISABLE TRIGGER USER;--> statement-breakpoint
UPDATE "entries" SET "words" = coalesce(array_length(regexp_split_to_array(nullif(trim("body_text"), ''), '\s+'), 1), 0) WHERE "body_text" <> '';--> statement-breakpoint
ALTER TABLE "entries" ENABLE TRIGGER USER;
