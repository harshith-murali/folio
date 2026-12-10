-- Lock every table against Supabase's auto-generated Data API (PostgREST), which exposes the
-- `public` schema to the anon/authenticated roles. With RLS enabled and no policies, those roles
-- can read and write nothing. The app connects as the table owner, which bypasses RLS, so this
-- has no effect on Folio itself or on plain (non-Supabase) PostgreSQL.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
