import assert from "node:assert/strict"
import test from "node:test"
import { prepareAllClubFixtures } from "../../../lib/clubAllCompetitionImport"

const fixture = (id: number, leagueId: number, round: string) => ({
  league: { id: leagueId, season: 2026, round }, fixture: { id, date: "2026-12-20T18:00:00+00:00", status: { short: "NS" } },
  teams: { home: { id: 1, name: "Club A" }, away: { id: 2, name: "Club B" } }, goals: { home: null, away: null },
})
const envelope = (response: unknown[]) => ({ response, results: response.length, errors: [], paging: { current: 1, total: 1 } })
const reviewed = [
  { providerLeagueId: 140, season: 2026, name: "LaLiga", type: "League" as const },
  { providerLeagueId: 143, season: 2026, name: "Copa del Rey", type: "Cup" as const },
]
const prepare = (response: unknown[], overrides = {}) => prepareAllClubFixtures({
  envelope: envelope(response), providerTeamId: 1, season: 2026, reviewed, ...overrides,
})

test("groups league and known cup ties; reports an unknown European competition for identity review", () => {
  const result = prepare([fixture(1, 140, "Regular Season - 18"), fixture(2, 143, "Round of 32"), fixture(3, 2, "League Stage - 6")])
  assert.deepEqual(result.ready.map(row => [row.competition.providerLeagueId, row.fixtures.length]), [[140, 1], [143, 1]])
  assert.deepEqual(result.pendingReview, [{ providerLeagueId: 2, season: 2026, fixtureCount: 1 }])
  assert.equal(result.ready[1].fixtures[0].round, "Round of 32")
})

test("new cup ties appear in a later complete observation; an absent cup does not produce an empty replacement", () => {
  assert.deepEqual(prepare([fixture(1, 140, "Regular Season - 18")]).ready.map(row => row.competition.providerLeagueId), [140])
  assert.deepEqual(prepare([fixture(1, 140, "Regular Season - 18"), fixture(2, 143, "Round of 32")]).ready.map(row => row.competition.providerLeagueId), [140, 143])
})

test("rejects duplicate fixtures, foreign club, wrong season and incomplete provider response", () => {
  assert.throws(() => prepare([fixture(1, 140, "Round 1"), fixture(1, 143, "Round 2")]), /CLUB_FIXTURE_SOURCE_INVALID/)
  assert.throws(() => prepare([fixture(1, 140, "Round 1")], { providerTeamId: 3 }), /CLUB_FIXTURE_SOURCE_INVALID/)
  assert.throws(() => prepare([{ ...fixture(1, 140, "Round 1"), league: { id: 140, season: 2025 } }]), /CLUB_FIXTURE_SOURCE_INVALID/)
  assert.throws(() => prepareAllClubFixtures({ envelope: { ...envelope([]), paging: { current: 1, total: 2 } }, providerTeamId: 1, season: 2026, reviewed }), /API_FOOTBALL_PAGINATED_RESPONSE/)
})

test("rejects ambiguous or mismatched reviewed competition metadata", () => {
  assert.throws(() => prepare([], { reviewed: [...reviewed, reviewed[0]] }), /CLUB_COMPETITION_REVIEW_INVALID/)
  assert.throws(() => prepare([], { reviewed: [{ ...reviewed[0], season: 2025 }] }), /CLUB_COMPETITION_REVIEW_INVALID/)
})
