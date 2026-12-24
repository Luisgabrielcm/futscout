-- Additive Real competition snapshots, independent of Game and the published LaLiga head.
CREATE TABLE "ClubRealCompetitionSnapshot" (
 id TEXT PRIMARY KEY, "clubId" TEXT NOT NULL REFERENCES "Club"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "providerLeagueId" INTEGER NOT NULL, season INTEGER NOT NULL, payload JSONB NOT NULL,
 "contentHash" TEXT NOT NULL, "fetchedAt" TIMESTAMPTZ(3) NOT NULL, "publishedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE UNIQUE INDEX "ClubRealCompetitionSnapshot_identity" ON "ClubRealCompetitionSnapshot"("clubId","providerLeagueId",season,"contentHash");
CREATE TABLE "ClubRealSeasonPublication" (
 id TEXT PRIMARY KEY, "clubId" TEXT NOT NULL REFERENCES "Club"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 season INTEGER NOT NULL, manifest JSONB NOT NULL,
 "previousPublicationId" TEXT REFERENCES "ClubRealSeasonPublication"(id) ON DELETE RESTRICT,
 "publishedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "ClubRealSeasonPublication_clubId_season_idx" ON "ClubRealSeasonPublication"("clubId",season);
CREATE TABLE "ClubRealSeasonCurrent" (
 "clubId" TEXT NOT NULL REFERENCES "Club"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 season INTEGER NOT NULL, "publicationId" TEXT UNIQUE REFERENCES "ClubRealSeasonPublication"(id) ON DELETE RESTRICT,
 revision INTEGER NOT NULL CHECK(revision>0), PRIMARY KEY("clubId",season)
);
CREATE FUNCTION club_real_competition_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CLUB_REAL_COMPETITION_IMMUTABLE'; END;
$$;
CREATE TRIGGER club_real_snapshot_immutable BEFORE UPDATE OR DELETE ON "ClubRealCompetitionSnapshot" FOR EACH ROW EXECUTE FUNCTION club_real_competition_immutable();
CREATE TRIGGER club_real_publication_immutable BEFORE UPDATE OR DELETE ON "ClubRealSeasonPublication" FOR EACH ROW EXECUTE FUNCTION club_real_competition_immutable();
