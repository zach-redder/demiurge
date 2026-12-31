ALTER TABLE "entries" ADD COLUMN "board" jsonb;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "cover" jsonb;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "written_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "stopped_at" integer;--> statement-breakpoint
CREATE INDEX "idx_entries_written_at" ON "entries" USING btree ("universe_id","written_at" DESC NULLS LAST) WHERE "entries"."written_at" is not null and "entries"."deleted_at" is null;
--> statement-breakpoint
-- An idea board is never shown to an audience: its lines are guesses.
CREATE OR REPLACE VIEW presenting.hidden AS
WITH RECURSIVE
  up AS ( -- From each scene a secret is revealed in, up to the piece that has the release date
    SELECT l.source_id AS reveal, l.target_id AS at FROM public.links l WHERE l.kind = 'reveal' AND l.deleted_at IS NULL
    UNION SELECT up.reveal, l.target_id FROM up JOIN public.links l ON l.source_id = up.at AND l.origin = 'part' AND l.deleted_at IS NULL
  ),
  told AS (
    SELECT up.reveal FROM up JOIN public.entries p ON p.id = up.at AND p.deleted_at IS NULL
    JOIN public.type_fields f ON f.type_id = p.type_id AND f.key = 'release' AND f.deleted_at IS NULL
    WHERE presenting.passed_at(p.fields->>f.id::text) <= now()
  ),
  secret AS (SELECT e.id FROM public.entries e JOIN public.entry_types t ON t.id = e.type_id WHERE t.key = 'reveal' AND e.id NOT IN (SELECT reveal FROM told)),
  gone AS (
    SELECT id FROM secret
    -- Ideas nobody has sorted yet can say anything, and so can an idea board
    UNION SELECT e.id FROM public.entries e JOIN public.entry_types t ON t.id = e.type_id WHERE t.key = 'inbox' OR t.layout = 'board'
    UNION SELECT l.target_id FROM public.links l JOIN public.relation_types r ON r.id = l.relation_type_id WHERE r.key = 'hides' AND l.deleted_at IS NULL AND l.source_id IN (SELECT id FROM secret)
    UNION SELECT l.source_id FROM gone JOIN public.links l ON l.target_id = gone.id AND l.origin = 'part' AND l.deleted_at IS NULL
  )
SELECT id FROM gone
UNION
-- Pictures and sounds placed only on hidden pages or in secret facts, or not placed at all but showing something hidden.
-- Any link to or from something hidden counts towards hiding; only a real placement on a page anyone may see counts against it.
-- Being placed is a row in asset_uses, a gallery, a link in a text, or a fact. A credit isn't: naming who drew it must not show it.
SELECT u.asset FROM (
  SELECT a.entry_id AS asset, u.entry_id AS page, false AS secret FROM public.assets a JOIN public.asset_uses u ON u.asset_id = a.id
  UNION ALL SELECT a.entry_id, l.source_id, coalesce(f.secret, false) FROM public.assets a JOIN public.links l ON l.target_id = a.entry_id AND l.deleted_at IS NULL AND l.origin IN ('pick', 'mention', 'field')
    LEFT JOIN public.type_fields f ON f.id = l.field_id WHERE l.relation_type_id NOT IN (SELECT id FROM public.relation_types WHERE key = 'worked_on')
  UNION ALL SELECT a.entry_id, e.id, f.secret FROM public.type_fields f JOIN public.entries e ON e.type_id = f.type_id JOIN public.assets a ON a.id::text = e.fields->>f.id::text WHERE f.kind = 'image'
  UNION ALL SELECT a.entry_id, l.target_id, true FROM public.assets a JOIN public.links l ON l.source_id = a.entry_id AND l.deleted_at IS NULL WHERE l.target_id IN (SELECT id FROM gone)
  UNION ALL SELECT a.entry_id, l.source_id, true FROM public.assets a JOIN public.links l ON l.target_id = a.entry_id AND l.deleted_at IS NULL WHERE l.source_id IN (SELECT id FROM gone)
) u JOIN public.entries e ON e.id = u.page
WHERE e.deleted_at IS NULL OR u.secret OR e.id IN (SELECT id FROM gone)
GROUP BY u.asset HAVING bool_and(u.secret OR u.page IN (SELECT id FROM gone));
--> statement-breakpoint
-- Where the writing stopped is the owner's business too.
CREATE OR REPLACE VIEW presenting.entries AS
SELECT e.id, e.universe_id, e.type_id, e.title, e.aliases, e.summary,
  CASE WHEN m.names OR e.body::text LIKE '%"flag"%' THEN presenting.without(e.body, (SELECT presenting.hidden_ids())) ELSE e.body END AS body,
  CASE WHEN m.names THEN '' ELSE e.body_text END AS body_text,
  e.fields - ARRAY(SELECT f.id::text FROM public.type_fields f WHERE f.secret) AS fields,
  ''::text AS author_notes, e.times, e.canon, e.work, e.words, CASE WHEN e.drawing IS NULL THEN NULL ELSE presenting.without(e.drawing, (SELECT presenting.hidden_ids())) END AS drawing, e.accent, e.icon, e.image_id, -e.version AS version, e.pinned_at, e.import_batch_id,
  CASE WHEN m.names THEN setweight(to_tsvector('english', e.title || ' ' || public.join_text(e.aliases)), 'A') || setweight(to_tsvector('english', e.summary), 'B') ELSE e.search END AS search,
  e.created_at, e.updated_at, e.deleted_at,
  NULL::jsonb AS board,
  CASE WHEN EXISTS (SELECT 1 FROM public.assets a WHERE a.id::text = e.cover->>'id' AND a.entry_id = ANY ((SELECT presenting.hidden_ids())::uuid[])) THEN NULL ELSE e.cover END AS cover,
  NULL::timestamptz AS written_at, NULL::integer AS stopped_at
FROM public.entries e
CROSS JOIN LATERAL (SELECT e.id = ANY ((SELECT presenting.naming_ids())::uuid[]) AS names) m
WHERE e.id <> ALL ((SELECT presenting.hidden_ids())::uuid[]) AND e.deleted_at IS NULL;
