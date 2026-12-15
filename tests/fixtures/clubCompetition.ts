import { prepareCompetitionPublication } from "../../lib/clubCompetitionPublication"
export const envelope = <T,>(response: T[]) => ({ errors: [], results: response.length, paging: { current: 1, total: 1 }, response })
export function competitionFixture(providerLeagueId = 39) {
  const club = { id: "test-club-33", slug: "club-33", apiFootballId: 33 }
  const row = { rank: 1, group: "Regular season", team: { id: 33, name: "Test Club 33" }, points: -1, goalsDiff: 5, all: { played: 5, win: 4, draw: 0, lose: 1, goals: { for: 9, against: 4 } } }
  return { leagueId: "test-league", leagueCountry: "England", providerLeagueId, season: 2026, fetchedAt: new Date("2026-12-14T12:00:00Z"),
    league: envelope([{ league: { id: providerLeagueId, type: "League" }, country: { name: "England" }, seasons: [{ year: 2026, start: "2026-08-01", end: "2027-06-30", current: true, coverage: { standings: true } }] }]),
    teams: envelope([{ team: { id: 33 } }, { team: { id: 44 } }]), standings: envelope([{ league: { id: providerLeagueId, season: 2026, standings: [[row]] } }]),
    fixtures: envelope([{ league: { id: providerLeagueId, season: 2026 }, fixture: { id: 101, date: "2026-12-14T18:00:00Z", status: { short: "NS" } }, teams: { home: { id: 33, name: "Test Club 33" }, away: { id: 44, name: "Test Club 44" } }, goals: { home: null, away: null } }]), clubs: [club] }
}
export const competitionBundle = () => prepareCompetitionPublication(competitionFixture())
export function changedBundle() {
  const input = competitionFixture()
  input.standings.response[0].league.standings[0][0].points = 14
  return prepareCompetitionPublication(input)
}
