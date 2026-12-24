-- Atomic publication of standings + fixture snapshots; no changes to players or economics.
CREATE TABLE "ClubCompetitionPublication" (
  id TEXT PRIMARY KEY,
  "leagueId" TEXT NOT NULL REFERENCES "League"(id) ON DELETE RESTRICT,
  manifest JSONB NOT NULL,
  "sourceEvidence" JSONB NOT NULL,
  "previousPublicationId" TEXT REFERENCES "ClubCompetitionPublication"(id) ON DELETE RESTRICT,
  "publishedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "ClubCompetitionPublication_leagueId_idx" ON "ClubCompetitionPublication"("leagueId");
CREATE TABLE "ClubCompetitionCurrent" (
  "leagueId" TEXT PRIMARY KEY REFERENCES "League"(id) ON DELETE RESTRICT,
  "publicationId" TEXT UNIQUE REFERENCES "ClubCompetitionPublication"(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK(revision > 0)
);

-- Published snapshots and receipts are append-only; rollback changes only Current.
CREATE FUNCTION club_competition_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'CLUB_COMPETITION_IMMUTABLE';
END;
$$;
CREATE TRIGGER league_standings_immutable BEFORE UPDATE OR DELETE ON "LeagueStandingsSnapshot" FOR EACH ROW EXECUTE FUNCTION club_competition_immutable();
CREATE TRIGGER club_fixtures_immutable BEFORE UPDATE OR DELETE ON "ClubFixtureSnapshot" FOR EACH ROW EXECUTE FUNCTION club_competition_immutable();
CREATE TRIGGER club_competition_receipt_immutable BEFORE UPDATE OR DELETE ON "ClubCompetitionPublication" FOR EACH ROW EXECUTE FUNCTION club_competition_immutable();
