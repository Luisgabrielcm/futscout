import { competitionHash } from "./clubCompetitionIntegrity"
import { readFixtureSnapshot, readStandingsSnapshot } from "./clubCompetitionSnapshot"

type Dict = Record<string, unknown>
const obj = (value: unknown): Dict | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Dict : null
const numberId = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0

export type SourceEnvelope = { errors: unknown; results: unknown; paging?: unknown; response: unknown }
export type LocalClub = { id: string; slug: string; apiFootballId: number | null; leagueId?: string; externalId?: string | null }

export function clubSourceResponse(envelope: unknown): unknown[] {
  const value = obj(envelope)
  if (!value || !Array.isArray(value.response) || value.results !== value.response.length ||
      !value.errors || (Array.isArray(value.errors) ? value.errors.length !== 0 : Object.keys(obj(value.errors) ?? { invalid: true }).length !== 0))
    throw new Error("API_FOOTBALL_INCOMPLETE_RESPONSE")
  const paging = obj(value.paging)
  if (!paging || paging.current !== 1 || paging.total !== 1) throw new Error("API_FOOTBALL_PAGINATED_RESPONSE")
  return value.response
}

export function prepareClubCompetition(input: {
  providerLeagueId: number
  season: number
  league: unknown
  teams: unknown
  standings: unknown
  fixtures: unknown
  clubs: readonly LocalClub[]
}) {
  const { providerLeagueId, season } = input
  if (!numberId(providerLeagueId) || !Number.isSafeInteger(season) || season < 2000 || season > 2100) throw new Error("INVALID_LEAGUE_SEASON")
  const sourceLeague = clubSourceResponse(input.league)
  if (sourceLeague.length !== 1 || obj(obj(sourceLeague[0])?.league)?.id !== providerLeagueId ||
      obj(obj(sourceLeague[0])?.league)?.type !== "League" ||
      !Array.isArray(obj(sourceLeague[0])?.seasons) ||
      !(obj(sourceLeague[0])?.seasons as unknown[]).some(row => obj(row)?.year === season)) throw new Error("LEAGUE_SEASON_NOT_CONFIRMED")
  const sourceTeams = clubSourceResponse(input.teams)
  if (!sourceTeams.length) throw new Error("TEAM_LIST_EMPTY")
  const teamIds = new Set<number>()
  for (const row of sourceTeams) {
    const teamId = obj(obj(row)?.team)?.id
    if (!numberId(teamId) || teamIds.has(teamId)) throw new Error("TEAM_LIST_AMBIGUOUS")
    teamIds.add(teamId)
  }
  const localIds = new Set<number>()
  const eligible: { id: string; slug: string; apiFootballId: number }[] = []
  for (const club of input.clubs) {
    if (club.apiFootballId === null || !teamIds.has(club.apiFootballId)) continue
    if (localIds.has(club.apiFootballId)) throw new Error("LOCAL_TEAM_ID_CONFLICT")
    localIds.add(club.apiFootballId)
    eligible.push({ id: club.id, slug: club.slug, apiFootballId: club.apiFootballId })
  }
  if (!eligible.length) throw new Error("NO_MATCHED_CLUBS")
  const standings = clubSourceResponse(input.standings)
  if (standings.length !== 1) throw new Error("STANDINGS_NOT_UNIQUE")
  const groupRows = (obj(standings[0])?.league as { standings?: unknown[][] })?.standings
  if (!Array.isArray(groupRows) || groupRows.flat().some(row => !teamIds.has(Number(obj(obj(row)?.team)?.id)))) throw Error("STANDINGS_NON_PARTICIPANT")
  for (const club of eligible) {
    if (!readStandingsSnapshot(standings[0], providerLeagueId, season, club.apiFootballId)) throw new Error("STANDINGS_IDENTITY_MISMATCH")
  }
  const fixtures = clubSourceResponse(input.fixtures)
  const fixtureIds = new Set<number>()
  for (const row of fixtures) {
    const item = obj(row), fixture = obj(item?.fixture), league = obj(item?.league), teams = obj(item?.teams)
    const home = obj(teams?.home)?.id, away = obj(teams?.away)?.id
    if (!numberId(fixture?.id) || fixtureIds.has(fixture.id) || !league || league.id !== providerLeagueId ||
        league.season !== season || !numberId(home) || !numberId(away) || home === away || !teamIds.has(home) || !teamIds.has(away))
      throw new Error("FIXTURE_IDENTITY_MISMATCH")
    fixtureIds.add(fixture.id)
  }
  const byClub = eligible.map(club => {
    const own = fixtures.filter(row => {
      const teams = obj(obj(row)?.teams)
      return obj(teams?.home)?.id === club.apiFootballId || obj(teams?.away)?.id === club.apiFootballId
    })
    if (!readFixtureSnapshot(own, providerLeagueId, season, club.apiFootballId)) throw new Error("CLUB_FIXTURES_INVALID")
    return { clubId: club.id, slug: club.slug, providerTeamId: club.apiFootballId,
      payload: own, contentHash: competitionHash(own) }
  })
  return { providerLeagueId, season, teamCount: teamIds.size, eligibleCount: eligible.length,
    excludedCount: input.clubs.length - eligible.length,
    standings: { payload: standings[0], contentHash: competitionHash(standings[0]) },
    fixtures: byClub }
}
