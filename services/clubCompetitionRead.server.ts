import "server-only"
import { prisma } from "../lib/prisma"
import { readFixtureSnapshot, readStandingsSnapshot } from "../lib/clubCompetitionSnapshot"

export async function getClubStandings(leagueId: string, providerTeamId: number | null) {
  if (!Number.isSafeInteger(providerTeamId) || providerTeamId === null || providerTeamId <= 0) return null
  const snapshots = await prisma.leagueStandingsSnapshot.findMany({
      where: { leagueId, provider: "API_FOOTBALL", publishedAt: { not: null } },
      orderBy: [{ season: "desc" }, { fetchedAt: "desc" }, { id: "desc" }], take: 5,
  })
  for (const snapshot of snapshots) {
    const groups = readStandingsSnapshot(snapshot.payload, snapshot.providerLeagueId, snapshot.season, providerTeamId)
    if (groups) return { season: snapshot.season, fetchedAt: snapshot.fetchedAt, groups }
  }
  return null
}

export async function getClubFixtures(clubId: string, providerTeamId: number | null) {
  if (!Number.isSafeInteger(providerTeamId) || providerTeamId === null || providerTeamId <= 0) return null
  const snapshots = await prisma.clubFixtureSnapshot.findMany({
    where: { clubId, provider: "API_FOOTBALL", providerTeamId, publishedAt: { not: null } },
    orderBy: [{ season: "desc" }, { fetchedAt: "desc" }, { id: "desc" }], take: 5,
  })
  for (const snapshot of snapshots) {
    const fixtures = readFixtureSnapshot(snapshot.payload, snapshot.providerLeagueId, snapshot.season, providerTeamId)
    if (fixtures) return { season: snapshot.season, fetchedAt: snapshot.fetchedAt, fixtures }
  }
  return null
}
