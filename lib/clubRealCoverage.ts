export type ClubIdentityRow = {
  id: string
  slug: string
  apiFootballId: number | null
  league: { id: string; slug: string }
}

export function summarizeClubRealCoverage(clubs: readonly ClubIdentityRow[]) {
  const leagues = new Map<string, { slug: string; clubs: number; withProviderTeamId: number }>()
  const missingTeamIds: string[] = []
  for (const club of clubs) {
    const league = leagues.get(club.league.id) ?? { slug: club.league.slug, clubs: 0, withProviderTeamId: 0 }
    league.clubs++
    if (club.apiFootballId !== null && Number.isSafeInteger(club.apiFootballId) && club.apiFootballId > 0) {
      league.withProviderTeamId++
    } else {
      missingTeamIds.push(club.slug)
    }
    leagues.set(club.league.id, league)
  }
  return {
    publicClubs: clubs.length,
    withProviderTeamId: clubs.length - missingTeamIds.length,
    unlinkedTeams: missingTeamIds.length,
    missingTeamIds: missingTeamIds.sort(),
    leagues: [...leagues.entries()].map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => a.slug.localeCompare(b.slug) || a.id.localeCompare(b.id)),
    // League has no provider identity in the current schema. Team IDs cannot
    // prove a standings/season binding on their own.
    verifiedLeagueSeasonBindings: 0,
  }
}
