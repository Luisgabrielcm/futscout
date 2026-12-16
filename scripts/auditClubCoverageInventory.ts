import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { clubCoverageInventory } from "../lib/clubCoverageInventory"
import { realCompetitionLeagueForClub } from "../lib/clubCompetitionIdentity"
import "./operationalEnv"

function manifestMembers(manifest: unknown): { id: string; apiFootballId: number }[] {
  if (!manifest || typeof manifest !== "object" || !("clubs" in manifest) || !Array.isArray(manifest.clubs)) return []
  return manifest.clubs.filter((row): row is { id: string; apiFootballId: number } =>
    !!row && typeof row === "object" && typeof row.id === "string" && Number.isSafeInteger(row.apiFootballId))
    .map(row => ({ id: row.id, apiFootballId: row.apiFootballId }))
}

async function main() {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL_REQUIRED")
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  try {
    const input = await db.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`
      const [clubs, leagues, identities, primary, extra] = await Promise.all([
        tx.club.findMany({ where: { eaImportVisibility: "PUBLIC" }, select: { id: true, slug: true, leagueId: true, apiFootballId: true } }),
        tx.league.findMany({ select: { id: true, slug: true, name: true, country: true } }),
        tx.brandAssetIdentity.findMany({ where: { entityType: "LEAGUE", provider: "api-football", status: "VERIFIED" }, select: { entityId: true, providerEntityId: true } }),
        tx.clubCompetitionCurrent.findMany({ select: { leagueId: true, publicationId: true, publication: { select: { manifest: true } } } }),
        tx.clubRealSeasonCurrent.findMany({ select: { clubId: true, season: true, publicationId: true } }),
      ])
      return { clubs: clubs.map(club => ({ ...club, competitionLeagueId: club.apiFootballId
        ? realCompetitionLeagueForClub(club.id, club.apiFootballId, club.leagueId) : club.leagueId })), leagues,
        verifiedLeagueIds: identities.filter(row => /^[1-9]\d*$/.test(row.providerEntityId)).map(row => ({ leagueId: row.entityId, providerLeagueId: Number(row.providerEntityId) })),
        primaryPointers: primary.map(row => ({ leagueId: row.leagueId, publicationId: row.publicationId,
          members: manifestMembers(row.publication?.manifest) })),
        extraPointers: extra }
    }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 30000 })
    const leagues = clubCoverageInventory(input)
    console.log(JSON.stringify({ kind: "club-coverage-inventory", generatedAt: new Date().toISOString(),
      scope: "POINTER_CANDIDATES_NOT_AUTHENTICATED_PUBLIC_COVERAGE",
      totals: { leagues: leagues.length, publicClubs: leagues.reduce((sum, row) => sum + row.publicClubs, 0),
        missingTeamId: leagues.reduce((sum, row) => sum + row.missingTeamId, 0),
        primaryPointerCandidates: leagues.reduce((sum, row) => sum + row.primaryPointerCandidates, 0) }, leagues }))
  } finally { await db.$disconnect() }
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Club inventory failed"); process.exitCode = 1 })
