BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
CREATE SCHEMA IF NOT EXISTS futscout_read;
CREATE TABLE IF NOT EXISTS futscout_read.source_metadata (
  id integer PRIMARY KEY CHECK(id=1), namespace uuid NOT NULL DEFAULT gen_random_uuid(), schema_version integer NOT NULL CHECK(schema_version=2)
);
INSERT INTO futscout_read.source_metadata(id,schema_version) VALUES(1,2) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS futscout_read.source_event (
  id bigserial PRIMARY KEY, source_xid bigint NOT NULL, source_table text NOT NULL, scope_keys text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(source_xid,source_table,scope_keys)
);
CREATE INDEX IF NOT EXISTS public_source_event_table ON futscout_read.source_event(source_table,id);
CREATE INDEX IF NOT EXISTS public_source_event_scope ON futscout_read.source_event USING gin(scope_keys);
CREATE TABLE IF NOT EXISTS futscout_read.public_projection (
  revision text NOT NULL CHECK(revision ~ '^[a-f0-9]{64}$'), kind text NOT NULL,
  input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'), payload text NOT NULL,
  payload_digest text NOT NULL CHECK(payload_digest ~ '^[a-f0-9]{64}$'), valid_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(revision,kind,input_hash)
);
CREATE INDEX IF NOT EXISTS public_projection_expiry ON futscout_read.public_projection(valid_until);
CREATE OR REPLACE VIEW futscout_read.public_source_tables AS
 SELECT c.oid,n.nspname,c.relname,
   -- Signed membership roots authenticate the complete selection, even on a
   -- single profile. Unknown/new tables must stay global, never inferred as
   -- player-local merely because they contain a playerId column.
   (n.nspname='public' AND c.relname IN ('Player','PlayerRealLifeStat')) AS scoped
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relkind IN ('r','p') AND n.nspname NOT LIKE 'pg_%' AND n.nspname NOT IN ('information_schema','futscout_catalog')
 AND NOT(n.nspname='public' AND c.relname IN ('_prisma_migrations','SyncState','SyncError','ApiFootballPlayerMatchAttempt','AdminLoginAttempt','AdminSession','AdminTotpStep'))
 AND NOT(n.nspname='futscout_read' AND c.relname IN ('source_event','source_metadata','public_projection'));
CREATE OR REPLACE FUNCTION futscout_read.keep_source_events() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN RAISE EXCEPTION 'PUBLIC_SOURCE_EVENTS_APPEND_ONLY'; END $$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='futscout_read.source_event'::regclass AND tgname='futscout_public_event_append_only') THEN
  CREATE TRIGGER futscout_public_event_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_read.source_event
    FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.keep_source_events();
 END IF;
END $$;
CREATE OR REPLACE FUNCTION futscout_read.track_source_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO futscout_read.source_event(source_xid,source_table)
 VALUES(txid_current(),format('%I.%I',TG_TABLE_SCHEMA,TG_TABLE_NAME)) ON CONFLICT DO NOTHING;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION futscout_read.track_player_source_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE before_row jsonb := '{}'::jsonb; after_row jsonb := '{}'::jsonb; keys text[];
BEGIN
 IF TG_OP<>'INSERT' THEN before_row:=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN after_row:=to_jsonb(NEW); END IF;
 IF TG_OP='UPDATE' AND before_row=after_row THEN RETURN NULL; END IF;
 SELECT COALESCE(array_agg(DISTINCT v ORDER BY v),'{}'::text[]) INTO keys FROM unnest(ARRAY[
  'player:'||(before_row->>'playerId'),'player:'||(after_row->>'playerId'),
  'player:'||(before_row->>'player_id'),'player:'||(after_row->>'player_id'),
  'ea:'||(before_row->>'eaPlayerId'),'ea:'||(after_row->>'eaPlayerId'),
  'ea:'||(before_row->>'ea_player_id'),'ea:'||(after_row->>'ea_player_id'),
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'player:'||(before_row->>'id') END,
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'player:'||(after_row->>'id') END,
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'ea:'||(before_row->>'externalId') END,
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'ea:'||(after_row->>'externalId') END,
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'slug:'||(before_row->>'slug') END,
  CASE WHEN TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' THEN 'slug:'||(after_row->>'slug') END
 ]) v WHERE v IS NOT NULL;
 IF TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME='Player' AND
   (TG_OP<>'UPDATE' OR before_row->'id' IS DISTINCT FROM after_row->'id' OR
    before_row->'externalId' IS DISTINCT FROM after_row->'externalId' OR
    before_row->'eaImportVisibility' IS DISTINCT FROM after_row->'eaImportVisibility') THEN
   keys:='{}'::text[];
 END IF;
 INSERT INTO futscout_read.source_event(source_xid,source_table,scope_keys)
 VALUES(txid_current(),format('%I.%I',TG_TABLE_SCHEMA,TG_TABLE_NAME),keys) ON CONFLICT DO NOTHING;
 RETURN NULL;
END $$;
-- Append-only visible count + max distinguish out-of-order commits without a
-- global counter lock. Player-owned changes additionally retain identity scopes.
CREATE OR REPLACE FUNCTION futscout_read.register_public_sources() RETURNS integer
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE r record; installed integer:=0;
BEGIN
 FOR r IN SELECT * FROM futscout_read.public_source_tables LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=r.oid AND tgname='futscout_public_source_changed' AND NOT tgisinternal) THEN
   IF r.scoped THEN
    EXECUTE format('CREATE TRIGGER futscout_public_source_changed AFTER TRUNCATE ON %I.%I FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.track_source_change()',r.nspname,r.relname);
   ELSE
    EXECUTE format('CREATE TRIGGER futscout_public_source_changed AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON %I.%I FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.track_source_change()',r.nspname,r.relname);
   END IF;
   INSERT INTO futscout_read.source_event(source_xid,source_table) VALUES(txid_current(),format('%I.%I',r.nspname,r.relname)) ON CONFLICT DO NOTHING;
   installed:=installed+1;
  END IF;
  IF r.scoped AND NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=r.oid AND tgname='futscout_public_row_changed' AND NOT tgisinternal) THEN
   EXECUTE format('CREATE TRIGGER futscout_public_row_changed AFTER INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION futscout_read.track_player_source_change()',r.nspname,r.relname);
  END IF;
 END LOOP;
 RETURN installed;
END $$;
SELECT futscout_read.register_public_sources();
COMMIT;
