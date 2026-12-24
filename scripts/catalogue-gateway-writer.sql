BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='10s';
SELECT pg_advisory_xact_lock(hashtext('futscout:catalogue-writer-binding:v1'));
CREATE TABLE futscout_catalog.writer_manifest (
  scope text NOT NULL,
  release_hash text NOT NULL,
  manifest text NOT NULL CHECK (octet_length(manifest) <= 800000),
  PRIMARY KEY (scope,release_hash),
  FOREIGN KEY (scope,release_hash) REFERENCES futscout_catalog.promotion_admission(scope,release_hash)
);
COMMIT;

