BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE SCHEMA futscout_honours;

-- This domain never updates a catalogue identity, roster or competition pointer.
CREATE TABLE futscout_honours.publication (
  id text PRIMARY KEY CHECK (id ~ '^ctp-[a-f0-9]{64}$'),
  edition_key text NOT NULL,
  payload text NOT NULL CHECK (octet_length(payload) <= 4000000),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  source_evidence jsonb NOT NULL,
  previous_id text REFERENCES futscout_honours.publication(id),
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE futscout_honours.record (
  publication_id text NOT NULL REFERENCES futscout_honours.publication(id),
  achievement_key text NOT NULL CHECK (achievement_key ~ '^[a-f0-9]{64}$'),
  record_id text NOT NULL CHECK (record_id ~ '^ctr-[a-f0-9]{64}$'),
  provider_team_id integer NOT NULL CHECK (provider_team_id > 0),
  result text NOT NULL CHECK (result IN ('CHAMPION','RUNNER_UP')),
  payload text NOT NULL,
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (publication_id, achievement_key)
);

CREATE TABLE futscout_honours.current (
  edition_key text PRIMARY KEY,
  publication_id text REFERENCES futscout_honours.publication(id),
  revision integer NOT NULL CHECK (revision > 0)
);

CREATE TABLE futscout_honours.club_projection (
  publication_id text NOT NULL REFERENCES futscout_honours.publication(id),
  club_id text NOT NULL REFERENCES public."Club"(id) ON DELETE RESTRICT,
  payload text NOT NULL,
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (publication_id,club_id)
);
CREATE INDEX club_honours_read ON futscout_honours.club_projection (club_id,publication_id);

CREATE FUNCTION futscout_honours.reject_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Club trophy evidence is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER trophy_publication_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_honours.publication
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_honours.reject_mutation();
CREATE TRIGGER trophy_record_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_honours.record
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_honours.reject_mutation();
CREATE TRIGGER trophy_projection_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_honours.club_projection
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_honours.reject_mutation();

COMMIT;
