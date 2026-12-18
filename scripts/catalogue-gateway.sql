-- Release packet. Apply with an approved migration operator after backup and preflight.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
SELECT pg_advisory_xact_lock(hashtext('futscout:catalogue-publication-schema:v1'));

-- Isolation is enforced by separate signed API capabilities. The managed database has one application identity.

CREATE SCHEMA futscout_catalog;

CREATE TABLE futscout_catalog."CatalogueRemoteReleaseJournal" (
  "releaseHash" text NOT NULL CHECK ("releaseHash" ~ '^[a-f0-9]{64}$'),
  step text NOT NULL CHECK (step ~ '^(db-publish|alias-publish|alias-rollback|db-rollback-[1-9][0-9]*)$'),
  state text NOT NULL CHECK (state IN ('INTENT', 'CONFIRMED', 'CONFLICT')),
  "createdAt" timestamptz NOT NULL DEFAULT clock_timestamp(),
  "finishedAt" timestamptz,
  PRIMARY KEY ("releaseHash", step)
);

CREATE FUNCTION futscout_catalog.check_journal_transition()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'INTENT' OR NEW."finishedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'CATALOGUE_JOURNAL_INTENT_REQUIRED' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF OLD.state <> 'INTENT' OR NEW.state NOT IN ('CONFIRMED', 'CONFLICT')
      OR NEW."releaseHash" <> OLD."releaseHash" OR NEW.step <> OLD.step
      OR NEW."createdAt" <> OLD."createdAt" THEN
      RAISE EXCEPTION 'CATALOGUE_JOURNAL_TRANSITION_REJECTED' USING ERRCODE = '23514';
    END IF;
    NEW."finishedAt" := clock_timestamp();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER catalogue_journal_transition
BEFORE INSERT OR UPDATE ON futscout_catalog."CatalogueRemoteReleaseJournal"
FOR EACH ROW EXECUTE FUNCTION futscout_catalog.check_journal_transition();

CREATE TABLE futscout_catalog.promotion_admission (
  scope text NOT NULL CHECK (scope ~ '^[a-f0-9]{64}$'),
  release_hash text NOT NULL CHECK (release_hash ~ '^[a-f0-9]{64}$'),
  baseline text NOT NULL CHECK (baseline ~ '^dpl_[A-Za-z0-9]+$'),
  candidate text NOT NULL CHECK (candidate ~ '^dpl_[A-Za-z0-9]+$' AND candidate <> baseline),
  active boolean NOT NULL DEFAULT false,
  PRIMARY KEY (scope, release_hash)
);

CREATE UNIQUE INDEX one_active_promotion_admission_per_alias ON futscout_catalog.promotion_admission(scope) WHERE active;

CREATE FUNCTION futscout_catalog.prevent_admission_rebinding()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF ROW(NEW.scope, NEW.release_hash, NEW.baseline, NEW.candidate) IS DISTINCT FROM
     ROW(OLD.scope, OLD.release_hash, OLD.baseline, OLD.candidate) THEN
    RAISE EXCEPTION 'CATALOGUE_PROMOTION_ADMISSION_IMMUTABLE' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER catalogue_admission_binding
BEFORE UPDATE ON futscout_catalog.promotion_admission
FOR EACH ROW EXECUTE FUNCTION futscout_catalog.prevent_admission_rebinding();

CREATE TABLE futscout_catalog.promotion_attempt (
  owner_id uuid PRIMARY KEY,
  scope text NOT NULL,
  release_hash text NOT NULL,
  holder text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('publish', 'rollback')),
  state text NOT NULL CHECK (state IN ('RUNNING', 'RECOVERY_REQUIRED', 'COMPLETED', 'RECONCILED')),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  recovered_by text,
  recovery_evidence text CHECK (recovery_evidence ~ '^[a-f0-9]{64}$'),
  FOREIGN KEY (scope, release_hash) REFERENCES futscout_catalog.promotion_admission
);

-- There is no time-based takeover. A crash strands the scope until reconciliation.
CREATE UNIQUE INDEX one_open_promotion_per_alias ON futscout_catalog.promotion_attempt(scope)
  WHERE state IN ('RUNNING', 'RECOVERY_REQUIRED');

CREATE FUNCTION futscout_catalog.claim_promotion(p_scope text, p_release text, p_owner uuid, p_actor text, p_mode text, p_baseline text, p_candidate text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
  WITH claimed AS (
    INSERT INTO futscout_catalog.promotion_attempt (owner_id, scope, release_hash, holder, mode, state)
    SELECT p_owner, a.scope, a.release_hash, p_actor, p_mode, 'RUNNING'
    FROM futscout_catalog.promotion_admission a
    WHERE a.scope = p_scope AND a.release_hash = p_release AND a.active AND a.baseline = p_baseline AND a.candidate = p_candidate
    ON CONFLICT DO NOTHING RETURNING owner_id
  )
  SELECT EXISTS (SELECT 1 FROM claimed);
$$;

CREATE FUNCTION futscout_catalog.owns_promotion(p_scope text, p_release text, p_owner uuid, p_actor text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM futscout_catalog.promotion_attempt p
    JOIN futscout_catalog.promotion_admission a USING (scope, release_hash)
    WHERE p.scope = p_scope AND p.release_hash = p_release AND p.owner_id = p_owner
      AND p.holder = p_actor AND p.state = 'RUNNING' AND a.active
  );
$$;

CREATE FUNCTION futscout_catalog.finish_promotion(p_scope text, p_release text, p_owner uuid, p_actor text, p_completed boolean)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
  WITH finished AS (
    UPDATE futscout_catalog.promotion_attempt SET
      state = CASE WHEN p_completed THEN 'COMPLETED' ELSE 'RECOVERY_REQUIRED' END,
      finished_at = clock_timestamp()
    WHERE scope = p_scope AND release_hash = p_release AND owner_id = p_owner
      AND holder = p_actor AND state = 'RUNNING'
    RETURNING owner_id
  )
  SELECT EXISTS (SELECT 1 FROM finished);
$$;

-- Only the independent recovery operator may close a stranded attempt.
-- This records external evidence. It does not rewrite an alias or a player record.
CREATE FUNCTION futscout_catalog.reconcile_promotion(p_scope text, p_owner uuid, p_actor text, p_live text, p_evidence_hash text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
  WITH reconciled AS (
    UPDATE futscout_catalog.promotion_attempt p
    SET state = 'RECONCILED', finished_at = clock_timestamp(),
      recovered_by = p_actor, recovery_evidence = p_evidence_hash
    FROM futscout_catalog.promotion_admission a
    WHERE p.owner_id = p_owner AND p.scope = p_scope AND p.scope = a.scope AND p.release_hash = a.release_hash
      AND p.state = 'RECOVERY_REQUIRED' AND p.holder <> p_actor
      AND p_evidence_hash ~ '^[a-f0-9]{64}$' AND p_live IN (a.baseline, a.candidate)
    RETURNING p.owner_id
  )
  SELECT EXISTS (SELECT 1 FROM reconciled);
$$;

-- Journal functions use the same durable admission as the alias writer.
CREATE FUNCTION futscout_catalog.release_step(p_scope text, p_release text, p_owner uuid, p_actor text, p_step text, p_transition text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE result text;
BEGIN
  IF p_step IS NULL OR p_step !~ '^(db-publish|alias-publish|alias-rollback|db-rollback-[1-9][0-9]*)$'
     OR p_transition IS NULL OR p_transition NOT IN ('OBSERVE', 'INTENT', 'CONFIRMED', 'CONFLICT') THEN
    RAISE EXCEPTION 'CATALOGUE_JOURNAL_STEP_INVALID' USING ERRCODE = '23514';
  END IF;
  -- Serialize journal mutations with release completion and retain scope across crashes.
  PERFORM 1 FROM futscout_catalog.promotion_attempt p
  JOIN futscout_catalog.promotion_admission a USING (scope, release_hash)
  WHERE p.scope = p_scope AND p.release_hash = p_release AND p.owner_id = p_owner
    AND p.holder = p_actor AND p.state = 'RUNNING' AND a.active
    AND (p_transition = 'OBSERVE' OR
      (p.mode = 'publish' AND p_step IN ('db-publish', 'alias-publish')) OR
      (p.mode = 'rollback' AND p_step NOT IN ('db-publish', 'alias-publish')))
  FOR UPDATE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATALOGUE_PROMOTION_OWNER_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_transition = 'OBSERVE' THEN
    SELECT state INTO result FROM futscout_catalog."CatalogueRemoteReleaseJournal"
    WHERE "releaseHash" = p_release AND step = p_step;
    RETURN COALESCE(result, 'ABSENT');
  END IF;
  IF p_transition = 'INTENT' THEN
    INSERT INTO futscout_catalog."CatalogueRemoteReleaseJournal" ("releaseHash", step, state)
    VALUES (p_release, p_step, p_transition);
    RETURN p_transition;
  END IF;
  UPDATE futscout_catalog."CatalogueRemoteReleaseJournal" SET state = p_transition
    WHERE "releaseHash" = p_release AND step = p_step AND state = 'INTENT';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATALOGUE_JOURNAL_TRANSITION_REJECTED' USING ERRCODE = '23514';
  END IF;
  RETURN p_transition;
END;
$$;

-- Called only after the old runner and any in-flight requests are fenced. The
-- audit hash attests that external check; the database cannot perform it.
CREATE FUNCTION futscout_catalog.fence_stopped_publisher(p_scope text, p_owner uuid, p_actor text, p_evidence_hash text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
  WITH fenced AS (
    UPDATE futscout_catalog.promotion_attempt
    SET state = 'RECOVERY_REQUIRED', finished_at = clock_timestamp(),
      recovered_by = p_actor, recovery_evidence = p_evidence_hash
    WHERE owner_id = p_owner AND scope = p_scope AND state = 'RUNNING' AND holder <> p_actor
      AND p_evidence_hash ~ '^[a-f0-9]{64}$'
    RETURNING owner_id
  )
  SELECT EXISTS (SELECT 1 FROM fenced);
$$;

CREATE TABLE futscout_catalog.gateway_request (
  nonce uuid PRIMARY KEY,
  actor text NOT NULL,
  body_hash text NOT NULL CHECK (body_hash ~ '^[a-f0-9]{64}$'),
  operation text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reply jsonb
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_namespace n, LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
    WHERE n.nspname='futscout_catalog' AND a.grantee=0 AND a.privilege_type IN ('USAGE','CREATE')
  ) THEN
    RAISE EXCEPTION 'CATALOGUE_CONTROL_SCHEMA_PUBLIC_ACCESS';
  END IF;
END;
$$;
COMMIT;

