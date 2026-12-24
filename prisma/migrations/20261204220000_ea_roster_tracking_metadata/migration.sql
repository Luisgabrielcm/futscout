-- CANDIDATE ONLY. Not installed locally or in Production. No Player/Club/League updates.
-- Promote to a Prisma migration only after checkout/deployed migration history reconciliation.
CREATE TABLE "EaRosterTrackingPublication" (
 "id" TEXT PRIMARY KEY,
 "scopeKey" TEXT NOT NULL,
 "payload" JSONB NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE ("id", "scopeKey"),
 CONSTRAINT "ea_roster_publication_payload" CHECK (
   jsonb_typeof("payload") = 'object' AND "payload" ?& ARRAY['id','scopeKey'] AND "payload"->>'id' = "id" AND "payload"->>'scopeKey' = "scopeKey"
 )
);
CREATE INDEX "ea_roster_publication_scope_time" ON "EaRosterTrackingPublication" ("scopeKey", "createdAt" DESC);
CREATE TABLE "EaRosterTrackingHead" (
 "scopeKey" TEXT PRIMARY KEY,
 "publicationId" TEXT NOT NULL,
 "version" INTEGER NOT NULL CHECK ("version">0),
 FOREIGN KEY ("publicationId", "scopeKey") REFERENCES "EaRosterTrackingPublication"("id", "scopeKey") ON DELETE RESTRICT
);
CREATE FUNCTION ea_roster_publication_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EA tracking publication history is immutable'; END $$;
CREATE TRIGGER "ea_roster_publication_immutable" BEFORE UPDATE OR DELETE ON "EaRosterTrackingPublication"
 FOR EACH ROW EXECUTE FUNCTION ea_roster_publication_immutable();
