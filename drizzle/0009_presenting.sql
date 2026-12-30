-- Presentation mode reads the world through these views, so what's hidden never leaves the database.
-- Anything not named here is read from the ordinary tables. A test fails when a column is added to a table but not to its view.
CREATE SCHEMA IF NOT EXISTS presenting;
--> statement-breakpoint
-- The moment a rough release date has fully passed. The same rule as whenRange in src/lib/release.ts.
CREATE OR REPLACE FUNCTION presenting.passed_at(w text) RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE y int;
BEGIN
  IF w IS NULL OR w !~ '^\d{4}(-(S[1-4]|\d\d(-\d\d)?))?$' THEN RETURN NULL; END IF;
  y := left(w, 4)::int;
  IF length(w) = 4 OR w LIKE '%-S4' THEN RETURN make_date(y + 1, 1, 1)::timestamp AT TIME ZONE 'UTC'; END IF;
  IF substr(w, 6, 1) = 'S' THEN RETURN make_date(y, substr(w, 7, 1)::int * 3 + 3, 1)::timestamp AT TIME ZONE 'UTC'; END IF;
  IF length(w) = 7 THEN RETURN (make_date(y, substr(w, 6, 2)::int, 1) + interval '1 month')::timestamp AT TIME ZONE 'UTC'; END IF;
  RETURN (make_date(y, substr(w, 6, 2)::int, substr(w, 9, 2)::int) + 1)::timestamp AT TIME ZONE 'UTC';
EXCEPTION WHEN OTHERS THEN RETURN NULL; -- Not a date, so not out
END $$;
--> statement-breakpoint
-- A text without its links to hidden pages, and without the owner's flags.
CREATE OR REPLACE FUNCTION presenting.without(node jsonb, hidden uuid[]) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF jsonb_typeof(node) = 'array' THEN
    RETURN (SELECT coalesce(jsonb_agg(presenting.without(x, hidden) ORDER BY n), '[]') FROM jsonb_array_elements(node) WITH ORDINALITY a(x, n) WHERE x->>'type' IS DISTINCT FROM 'flag' AND NOT coalesce(x->>'entryId' = ANY (hidden::text[]), false));
  ELSIF jsonb_typeof(node) = 'object' THEN
    IF node->'attrs'->>'id' = ANY (hidden::text[]) THEN
      RETURN CASE WHEN node->>'type' = 'mention' THEN '{"type":"text","text":"(hidden)"}'::jsonb ELSE '{"type":"paragraph"}'::jsonb END;
    END IF;
    RETURN (SELECT coalesce(jsonb_object_agg(key, presenting.without(value, hidden)), '{}') FROM jsonb_each(node));
  END IF;
  RETURN node;
END $$;
--> statement-breakpoint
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
    -- Ideas nobody has sorted yet can say anything
    UNION SELECT e.id FROM public.entries e JOIN public.entry_types t ON t.id = e.type_id WHERE t.key = 'inbox'
    UNION SELECT l.target_id FROM public.links l JOIN public.relation_types r ON r.id = l.relation_type_id WHERE r.key = 'hides' AND l.deleted_at IS NULL AND l.source_id IN (SELECT id FROM secret)
    UNION SELECT l.source_id FROM gone JOIN public.links l ON l.target_id = gone.id AND l.origin = 'part' AND l.deleted_at IS NULL
  )
SELECT id FROM gone
UNION
-- Pictures and sounds used on hidden pages and nowhere else
SELECT a.entry_id FROM public.assets a JOIN public.asset_uses u ON u.asset_id = a.id GROUP BY a.entry_id HAVING bool_and(u.entry_id IN (SELECT id FROM gone));
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.type_fields AS SELECT * FROM public.type_fields WHERE NOT secret;
--> statement-breakpoint
-- Versions are negative, and no save accepts one: what's read here can never be written over the real page.
CREATE OR REPLACE VIEW presenting.entries AS
SELECT e.id, e.universe_id, e.type_id, e.title, e.aliases, e.summary,
  CASE WHEN m.names OR e.body::text LIKE '%"flag"%' THEN presenting.without(e.body, ARRAY(SELECT id FROM presenting.hidden)) ELSE e.body END AS body,
  CASE WHEN m.names THEN '' ELSE e.body_text END AS body_text,
  e.fields - ARRAY(SELECT f.id::text FROM public.type_fields f WHERE f.secret) AS fields,
  ''::text AS author_notes, e.times, e.canon, e.work, e.words, CASE WHEN e.drawing IS NULL THEN NULL ELSE presenting.without(e.drawing, ARRAY(SELECT id FROM presenting.hidden)) END AS drawing, e.accent, e.icon, e.image_id, -e.version AS version, e.pinned_at, e.import_batch_id,
  CASE WHEN m.names THEN setweight(to_tsvector('english', e.title || ' ' || public.join_text(e.aliases)), 'A') || setweight(to_tsvector('english', e.summary), 'B') ELSE e.search END AS search,
  e.created_at, e.updated_at, e.deleted_at
FROM public.entries e
CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.links l WHERE l.source_id = e.id AND l.origin = 'mention' AND l.deleted_at IS NULL AND l.target_id IN (SELECT id FROM presenting.hidden)) AS names) m
WHERE e.id NOT IN (SELECT id FROM presenting.hidden) AND e.deleted_at IS NULL;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.links AS
SELECT l.id, l.universe_id, l.source_id, l.target_id, l.relation_type_id, l.origin, l.field_id,
  -- A sentence that names this page may name a hidden one too
  CASE WHEN EXISTS (SELECT 1 FROM public.links x WHERE x.source_id = l.source_id AND x.origin = 'mention' AND x.deleted_at IS NULL AND x.target_id IN (SELECT id FROM presenting.hidden)) THEN '[]'::jsonb ELSE l.contexts END AS contexts,
  l.note, l.kind, l.spot, l.slot, l.starts, l.ends, l.position, l.created_at, l.updated_at, l.deleted_at
FROM public.links l
WHERE l.source_id NOT IN (SELECT id FROM presenting.hidden) AND l.target_id NOT IN (SELECT id FROM presenting.hidden)
  AND (l.field_id IS NULL OR l.field_id NOT IN (SELECT id FROM public.type_fields WHERE secret));
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.assets AS SELECT * FROM public.assets WHERE entry_id NOT IN (SELECT id FROM presenting.hidden);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.asset_uses AS SELECT * FROM public.asset_uses WHERE entry_id NOT IN (SELECT id FROM presenting.hidden);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.entry_tags AS SELECT * FROM public.entry_tags WHERE entry_id NOT IN (SELECT id FROM presenting.hidden);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.writing_days AS SELECT * FROM public.writing_days WHERE entry_id NOT IN (SELECT id FROM presenting.hidden);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.map_objects AS
WITH RECURSIVE away AS (
  SELECT id FROM public.map_objects WHERE entry_id IN (SELECT id FROM presenting.hidden)
  UNION SELECT o.id FROM away JOIN public.map_objects o ON o.parent_id = away.id -- A moon has nowhere to be without its planet
)
SELECT * FROM public.map_objects WHERE id NOT IN (SELECT id FROM away);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.tags AS SELECT * FROM public.tags t WHERE NOT EXISTS (SELECT 1 FROM public.entry_tags x WHERE x.tag_id = t.id) OR EXISTS (SELECT 1 FROM presenting.entry_tags x WHERE x.tag_id = t.id);
--> statement-breakpoint
-- The owner's own business: earlier versions, flags, plans, money, searches, imports, and what the editor said.
CREATE OR REPLACE VIEW presenting.saved_views AS SELECT * FROM public.saved_views WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.import_batches AS SELECT * FROM public.import_batches WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.revisions AS SELECT * FROM public.revisions WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.flags AS SELECT * FROM public.flags WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.tasks AS SELECT * FROM public.tasks WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.commissions AS SELECT * FROM public.commissions WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.editor_notes AS SELECT * FROM public.editor_notes WHERE false;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.entry_reads AS SELECT * FROM public.entry_reads WHERE false;
--> statement-breakpoint
-- Pages deleted for good now take these with them; this clears what earlier deletions left.
DELETE FROM public.editor_notes n WHERE NOT EXISTS (SELECT 1 FROM public.entries e WHERE e.id = n.entry_id);
--> statement-breakpoint
DELETE FROM public.entry_reads r WHERE NOT EXISTS (SELECT 1 FROM public.entries e WHERE e.id = r.entry_id);
