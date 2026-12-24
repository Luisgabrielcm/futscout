import { clubSourceResponse } from "./clubCompetitionImport"
import { readFixtureSnapshot, type FixtureRow } from "./clubCompetitionSnapshot"

type Dict = Record<string, unknown>
const object = (value: unknown): Dict | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Dict : null
const validId = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0

export type ReviewedCompetition = {
  providerLeagueId: number
  season: number
  name: string
  type: "League" | "Cup"
}

/** /fixtures?team=ID&season=YYYY spans competitions. An unreviewed ID is reported, never published. */
export function prepareAllClubFixtures(input: {
  envelope: unknown
  providerTeamId: number
  season: number
  reviewed: readonly ReviewedCompetition[]
}) {
  if (!validId(input.providerTeamId) || !Number.isSafeInteger(input.season) || input.season < 2000) throw Error("CLUB_SEASON_INVALID")
  const reviewed = new Map<number, ReviewedCompetition>()
  for (const row of input.reviewed) {
    if (!validId(row.providerLeagueId) || row.season !== input.season || !row.name.trim() ||
        (row.type !== "League" && row.type !== "Cup") || reviewed.has(row.providerLeagueId)) throw Error("CLUB_COMPETITION_REVIEW_INVALID")
    reviewed.set(row.providerLeagueId, row)
  }
  const groups = new Map<number, unknown[]>(), matchIds = new Set<number>()
  for (const row of clubSourceResponse(input.envelope)) {
    const entry = object(row), league = object(entry?.league), fixture = object(entry?.fixture)
    if (!league || !validId(league.id) || league.season !== input.season ||
        !fixture || !validId(fixture.id) || matchIds.has(fixture.id)) throw Error("CLUB_FIXTURE_SOURCE_INVALID")
    matchIds.add(fixture.id)
    const payload = groups.get(league.id) ?? []
    payload.push(row)
    groups.set(league.id, payload)
  }
  const ready: { competition: ReviewedCompetition; payload: unknown[]; fixtures: FixtureRow[] }[] = []
  const pendingReview: { providerLeagueId: number; season: number; fixtureCount: number }[] = []
  for (const [providerLeagueId, payload] of groups) {
    const fixtures = readFixtureSnapshot(payload, providerLeagueId, input.season, input.providerTeamId)
    if (!fixtures) throw Error("CLUB_FIXTURE_SOURCE_INVALID")
    const competition = reviewed.get(providerLeagueId)
    if (competition) ready.push({ competition, payload, fixtures })
    else pendingReview.push({ providerLeagueId, season: input.season, fixtureCount: fixtures.length })
  }
  return { ready: ready.sort((a, b) => a.competition.providerLeagueId - b.competition.providerLeagueId),
    pendingReview: pendingReview.sort((a, b) => a.providerLeagueId - b.providerLeagueId) }
}
