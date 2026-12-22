-- Additive control-plane update. Uses the same scope and open-attempt index.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE futscout_catalog.promotion_admission ADD COLUMN data_only boolean NOT NULL DEFAULT false;
DO $$
DECLARE constraint_name text;
BEGIN
  SELECT conname INTO STRICT constraint_name
  FROM pg_constraint
  WHERE conrelid = 'futscout_catalog.promotion_admission'::regclass
    AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%candidate <> baseline%';
  EXECUTE format('ALTER TABLE futscout_catalog.promotion_admission DROP CONSTRAINT %I', constraint_name);
END
$$;
ALTER TABLE futscout_catalog.promotion_admission ADD CONSTRAINT catalogue_admission_kind
CHECK (candidate ~ '^dpl_[A-Za-z0-9]+$' AND data_only = (candidate = baseline));
DROP INDEX futscout_catalog.one_active_promotion_admission_per_alias;
CREATE UNIQUE INDEX one_active_promotion_admission_per_alias
ON futscout_catalog.promotion_admission(scope) WHERE active AND NOT data_only;
CREATE OR REPLACE FUNCTION futscout_catalog.prevent_admission_rebinding()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF ROW(NEW.scope, NEW.release_hash, NEW.baseline, NEW.candidate, NEW.data_only)
      IS DISTINCT FROM ROW(OLD.scope, OLD.release_hash, OLD.baseline, OLD.candidate, OLD.data_only) THEN
    RAISE EXCEPTION 'CATALOGUE_PROMOTION_ADMISSION_IMMUTABLE' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
COMMIT;
