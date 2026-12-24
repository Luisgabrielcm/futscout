BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE SCHEMA futscout_read;

CREATE TABLE futscout_read.generation (
  kind text NOT NULL CHECK (kind IN ('player-v1', 'potential-v1', 'historical-value-v1', 'dataset-value-v1', 'estimate-v1')),
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  row_count integer NOT NULL CHECK (row_count >= 0),
  PRIMARY KEY (kind, digest)
);

CREATE TABLE futscout_read.player (
  kind text NOT NULL DEFAULT 'player-v1' CHECK (kind = 'player-v1'),
  digest text NOT NULL,
  e text NOT NULL, i text NOT NULL, b date NOT NULL, a boolean NOT NULL,
  o integer, p text, c text, f boolean NOT NULL,
  u integer, s text[], t text, n text, g text, d date, h boolean,
  m boolean, r double precision, j boolean, k text[],
  v integer, w integer, x integer, y integer, z integer, q integer,
  PRIMARY KEY (digest, e, i, b),
  UNIQUE (digest, i),
  FOREIGN KEY (kind, digest) REFERENCES futscout_read.generation (kind, digest)
);

CREATE INDEX indexed_catalogue_club ON futscout_read.player (digest, c, i) WHERE a AND NOT f;

CREATE TABLE futscout_read.reference (
  kind text NOT NULL CHECK (kind <> 'player-v1'),
  digest text NOT NULL,
  player_id text NOT NULL DEFAULT '', ea_id text NOT NULL DEFAULT '',
  provider text NOT NULL DEFAULT '', content_hash text NOT NULL DEFAULT '', potential integer,
  PRIMARY KEY (kind, digest, player_id, ea_id, provider, content_hash),
  FOREIGN KEY (kind, digest) REFERENCES futscout_read.generation (kind, digest)
);

CREATE TABLE futscout_read.club_projection (
  kind text NOT NULL CHECK (kind IN ('competition-v1', 'real-season-v1')),
  publication_id text NOT NULL,
  club_id text NOT NULL,
  payload text NOT NULL CHECK (octet_length(payload) <= 8388608),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (kind, publication_id, club_id)
);

CREATE FUNCTION futscout_read.reject_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Indexed catalogue projections are append-only' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER generation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_read.generation
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.reject_mutation();
CREATE TRIGGER player_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_read.player
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.reject_mutation();
CREATE TRIGGER reference_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_read.reference
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.reject_mutation();
CREATE TRIGGER club_projection_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON futscout_read.club_projection
  FOR EACH STATEMENT EXECUTE FUNCTION futscout_read.reject_mutation();

CREATE FUNCTION futscout_read.require_generation(p_kind text, p_digest text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM futscout_read.generation WHERE kind = p_kind AND digest = p_digest) THEN
    RAISE EXCEPTION 'Indexed catalogue generation is unavailable' USING ERRCODE = '55000';
  END IF;
  RETURN p_digest;
END;
$$;

COMMIT;
