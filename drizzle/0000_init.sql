CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
