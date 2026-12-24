export type CatalogClub = { id: string; slug: string; leagueId: string; competitionLeagueId: string; apiFootballId: number | null }
export type CatalogLeague = { id: string; slug: string; name: string; country: string }
export type PublishedLeaguePointer = { leagueId: string; publicationId: string | null; members: readonly { id: string; apiFootballId: number }[] }
export type PublishedClubPointer = { clubId: string; season: number; publicationId: string | null }

/** Pointer presence is only a candidate for coverage; the public reader still authenticates the payload. */
export function clubCoverageInventory(input: {
  clubs: readonly CatalogClub[]
  leagues: readonly CatalogLeague[]
  verifiedLeagueIds: readonly { leagueId: string; providerLeagueId: number }[]
  primaryPointers: readonly PublishedLeaguePointer[]
  extraPointers: readonly PublishedClubPointer[]
}) {
  const unique = <T>(rows: readonly T[], key: (row: T) => string) => {
    const map = new Map<string, T>()
    for (const row of rows) {
      const id = key(row)
      if (map.has(id)) throw Error("CLUB_COVERAGE_INVENTORY_DUPLICATE")
      map.set(id, row)
    }
    return map
  }
  const clubs = unique(input.clubs, row => row.id)
  const leagues = unique(input.leagues, row => row.id)
  const identities = unique(input.verifiedLeagueIds, row => row.leagueId)
  const primary = unique(input.primaryPointers, row => row.leagueId)
  const extras = new Map<string, number[]>()
  for (const row of input.extraPointers) if (row.publicationId) {
    const years = extras.get(row.clubId) ?? []
    if (years.includes(row.season)) throw Error("CLUB_COVERAGE_INVENTORY_DUPLICATE")
    years.push(row.season)
    extras.set(row.clubId, years)
  }
  const byLeague = new Map<string, ReturnType<typeof perClub>[]>()
  function perClub(club: CatalogClub) {
    const identity = identities.get(club.competitionLeagueId)
    const pointer = primary.get(club.competitionLeagueId)
    return { id: club.id, slug: club.slug, apiFootballId: club.apiFootballId,
      competitionLeagueId: club.competitionLeagueId,
      teamIdPresent: Number.isSafeInteger(club.apiFootballId) && Number(club.apiFootballId) > 0,
      leagueIdentityPresent: !!identity,
      primaryPointerCandidate: !!pointer?.publicationId && pointer.members.some(member => member.id === club.id && member.apiFootballId === club.apiFootballId),
      extraPointerSeasons: (extras.get(club.id) ?? []).sort((a, b) => a - b) }
  }
  for (const club of clubs.values()) {
    if (!leagues.has(club.leagueId) || !leagues.has(club.competitionLeagueId)) throw Error("CLUB_COVERAGE_LEAGUE_MISSING")
    const list = byLeague.get(club.leagueId) ?? []
    list.push(perClub(club))
    byLeague.set(club.leagueId, list)
  }
  return [...leagues.values()].map(league => {
    const members = (byLeague.get(league.id) ?? []).sort((a, b) => a.slug.localeCompare(b.slug))
    return { league, providerLeagueId: identities.get(league.id)?.providerLeagueId ?? null,
      publicClubs: members.length, missingTeamId: members.filter(row => !row.teamIdPresent).length,
      primaryPointerCandidates: members.filter(row => row.primaryPointerCandidate).length,
      extraPointerCandidates: members.filter(row => row.extraPointerSeasons.length > 0).length,
      clubs: members }
  }).filter(row => row.publicClubs > 0).sort((a, b) => a.league.slug.localeCompare(b.league.slug))
}
