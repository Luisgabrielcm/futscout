-- Prepared additive migration. Apply only with a reviewed identity/import plan.
CREATE TABLE "LeagueStandingsSnapshot" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "leagueId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerLeagueId" INTEGER NOT NULL,
  "season" INTEGER NOT NULL,
  "payload" JSONB NOT NULL,
  "contentHash" TEXT NOT NULL,
  "fetchedAt" TIMESTAMPTZ(3) NOT NULL,
  "publishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeagueStandingsSnapshot_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LeagueStandingsSnapshot_identity" ON "LeagueStandingsSnapshot"("leagueId", "provider", "providerLeagueId", "season", "contentHash");
CREATE INDEX "LeagueStandingsSnapshot_latest" ON "LeagueStandingsSnapshot"("leagueId", "season" DESC, "fetchedAt" DESC);

CREATE TABLE "ClubFixtureSnapshot" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "clubId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerLeagueId" INTEGER NOT NULL,
  "providerTeamId" INTEGER NOT NULL,
  "season" INTEGER NOT NULL,
  "payload" JSONB NOT NULL,
  "contentHash" TEXT NOT NULL,
  "fetchedAt" TIMESTAMPTZ(3) NOT NULL,
  "publishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubFixtureSnapshot_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubFixtureSnapshot_identity" ON "ClubFixtureSnapshot"("clubId", "provider", "providerLeagueId", "providerTeamId", "season", "contentHash");
CREATE INDEX "ClubFixtureSnapshot_latest" ON "ClubFixtureSnapshot"("clubId", "season" DESC, "fetchedAt" DESC);
