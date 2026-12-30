-- Presentation mode: hides three things it still showed, and works out what's hidden once for each question instead of once for each row.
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
-- Pictures and sounds used only on hidden pages or in secret facts. A use is a row of its own, a place in a gallery, a link in a text or a picture fact.
SELECT u.asset FROM (
  SELECT a.entry_id AS asset, u.entry_id IN (SELECT id FROM gone) AS secret FROM public.assets a JOIN public.asset_uses u ON u.asset_id = a.id
  UNION ALL SELECT a.entry_id, l.source_id IN (SELECT id FROM gone) OR coalesce(f.secret, false) FROM public.assets a JOIN public.links l ON l.target_id = a.entry_id AND l.deleted_at IS NULL LEFT JOIN public.type_fields f ON f.id = l.field_id
  UNION ALL SELECT a.entry_id, f.secret OR e.id IN (SELECT id FROM gone) FROM public.type_fields f JOIN public.entries e ON e.type_id = f.type_id AND e.deleted_at IS NULL JOIN public.assets a ON a.id::text = e.fields->>f.id::text WHERE f.kind = 'image'
) u GROUP BY u.asset HAVING bool_and(u.secret);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION presenting.hidden_ids() RETURNS uuid[] LANGUAGE sql STABLE AS $$ SELECT coalesce(array_agg(id), '{}') FROM presenting.hidden $$;
--> statement-breakpoint
-- Pages whose text names a hidden one
CREATE OR REPLACE FUNCTION presenting.naming_ids() RETURNS uuid[] LANGUAGE sql STABLE AS $$ SELECT coalesce(array_agg(DISTINCT l.source_id), '{}') FROM public.links l WHERE l.origin = 'mention' AND l.deleted_at IS NULL AND l.target_id = ANY ((SELECT presenting.hidden_ids())::uuid[]) $$;
--> statement-breakpoint
-- Versions are negative, and no save accepts one: what's read here can never be written over the real page.
CREATE OR REPLACE VIEW presenting.entries AS
SELECT e.id, e.universe_id, e.type_id, e.title, e.aliases, e.summary,
  CASE WHEN m.names OR e.body::text LIKE '%"flag"%' THEN presenting.without(e.body, (SELECT presenting.hidden_ids())) ELSE e.body END AS body,
  CASE WHEN m.names THEN '' ELSE e.body_text END AS body_text,
  e.fields - ARRAY(SELECT f.id::text FROM public.type_fields f WHERE f.secret) AS fields,
  ''::text AS author_notes, e.times, e.canon, e.work, e.words, CASE WHEN e.drawing IS NULL THEN NULL ELSE presenting.without(e.drawing, (SELECT presenting.hidden_ids())) END AS drawing, e.accent, e.icon, e.image_id, -e.version AS version, e.pinned_at, e.import_batch_id,
  CASE WHEN m.names THEN setweight(to_tsvector('english', e.title || ' ' || public.join_text(e.aliases)), 'A') || setweight(to_tsvector('english', e.summary), 'B') ELSE e.search END AS search,
  e.created_at, e.updated_at, e.deleted_at
FROM public.entries e
CROSS JOIN LATERAL (SELECT e.id = ANY ((SELECT presenting.naming_ids())::uuid[]) AS names) m
WHERE e.id <> ALL ((SELECT presenting.hidden_ids())::uuid[]) AND e.deleted_at IS NULL;
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.links AS
SELECT l.id, l.universe_id, l.source_id, l.target_id, l.relation_type_id, l.origin, l.field_id,
  -- A sentence that names this page may name a hidden one too
  CASE WHEN l.source_id = ANY ((SELECT presenting.naming_ids())::uuid[]) THEN '[]'::jsonb ELSE l.contexts END AS contexts,
  -- What someone was hired to do stays between them and the owner
  CASE WHEN l.relation_type_id IN (SELECT id FROM public.relation_types WHERE key = 'worked_on') THEN '' ELSE l.note END AS note, l.kind, l.spot, l.slot, l.starts, l.ends, l.position, l.created_at, l.updated_at, l.deleted_at
FROM public.links l
WHERE l.source_id <> ALL ((SELECT presenting.hidden_ids())::uuid[]) AND l.target_id <> ALL ((SELECT presenting.hidden_ids())::uuid[])
  AND (l.field_id IS NULL OR l.field_id NOT IN (SELECT id FROM public.type_fields WHERE secret));
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.assets AS SELECT * FROM public.assets WHERE entry_id <> ALL ((SELECT presenting.hidden_ids())::uuid[]);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.asset_uses AS SELECT * FROM public.asset_uses WHERE entry_id <> ALL ((SELECT presenting.hidden_ids())::uuid[]);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.entry_tags AS SELECT * FROM public.entry_tags WHERE entry_id <> ALL ((SELECT presenting.hidden_ids())::uuid[]);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.writing_days AS SELECT * FROM public.writing_days WHERE entry_id <> ALL ((SELECT presenting.hidden_ids())::uuid[]);
--> statement-breakpoint
CREATE OR REPLACE VIEW presenting.map_objects AS
WITH RECURSIVE away AS (
  SELECT id FROM public.map_objects WHERE entry_id = ANY ((SELECT presenting.hidden_ids())::uuid[])
  UNION SELECT o.id FROM away JOIN public.map_objects o ON o.parent_id = away.id -- A moon has nowhere to be without its planet
)
SELECT * FROM public.map_objects WHERE id NOT IN (SELECT id FROM away);
--> statement-breakpoint
-- Labels are kept by object, so one for a hidden object goes with it
CREATE OR REPLACE VIEW presenting.map_views AS
SELECT v.id, v.universe_id, v.name,
  v.data || jsonb_build_object(
    'labels', (SELECT coalesce(jsonb_object_agg(k, x), '{}') FROM jsonb_each(coalesce(v.data->'labels', '{}')) j(k, x) WHERE k IN (SELECT id::text FROM presenting.map_objects)),
    'hidden', (SELECT coalesce(jsonb_agg(x), '[]') FROM jsonb_array_elements(coalesce(v.data->'hidden', '[]')) j(x) WHERE x #>> '{}' IN (SELECT id::text FROM presenting.map_objects))) AS data,
  v.position, v.created_at, v.updated_at, v.deleted_at
FROM public.map_views v;
