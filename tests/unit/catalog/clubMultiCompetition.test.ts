import assert from "node:assert/strict"
import test from "node:test"
import { clubSchedule, competitionView, reportedCupStage, type ClubCompetition } from "../../../lib/clubMultiCompetition"
import type { FixtureRow } from "../../../lib/clubCompetitionSnapshot"

const match = (id: number, date: string, round: string, status: string): FixtureRow => ({
  id, date, round, status, homeId: 1, awayId: 2, home: "A", away: "B", homeGoals: null,
  awayGoals: null, isHome: true, opponent: "B",
})
const competition = (providerLeagueId: number, type: "League" | "Cup", fixtures: FixtureRow[]): ClubCompetition => ({
  providerLeagueId, season: 2026, type, name: type === "League" ? "LaLiga" : "Copa del Rey",
  fetchedAt: new Date("2026-12-14T23:00:00Z"), fixtures,
})

test("combines scheduled league and newly reported cup ties without inventing later rounds", () => {
  const league = competition(140, "League", [match(10, "2027-01-01T18:00:00Z", "Regular Season - 20", "NS")])
  const cup = competition(143, "Cup", [match(20, "2026-12-20T18:00:00Z", "Round of 32", "NS")])
  const matches = clubSchedule(1, [league, cup])
  assert.deepEqual(matches.map(row => [row.id, row.competitionId]), [[20, 143], [10, 140]])
  assert.deepEqual(reportedCupStage(matches, 143), { label: "Round of 32", kind: "NEXT_REPORTED" })
  assert.equal(reportedCupStage(matches, 999), null)
})

test("completed cup tie is only the last reported phase until another fixture exists", () => {
  const rows = clubSchedule(1, [competition(143, "Cup", [match(20, "2026-12-20T18:00:00Z", "Round of 32", "FT")])])
  assert.deepEqual(reportedCupStage(rows, 143), { label: "Round of 32", kind: "LAST_REPORTED" })
})

test("a live cup tie takes priority over a later scheduled round", () => {
  const rows = clubSchedule(1, [competition(143, "Cup", [
    match(20, "2026-12-20T18:00:00Z", "Round of 32", "1H"),
    match(21, "2027-01-20T18:00:00Z", "Round of 16", "NS"),
  ])])
  assert.deepEqual(reportedCupStage(rows, 143), { label: "Round of 32", kind: "IN_PROGRESS" })
})

test("European league phase uses its own table; knockout cup shows the last reported phase", () => {
  const europe = { ...competition(2, "Cup", []), name: "Champions League", standings: [{ rows: [] }] }
  const copa = competition(143, "Cup", [match(20, "2026-12-20T18:00:00Z", "Round of 32", "FT")])
  const matches = clubSchedule(1, [europe, copa])
  assert.equal(competitionView(europe, matches).kind, "STANDINGS")
  assert.deepEqual(competitionView(copa, matches), { kind: "CUP_STAGE", stage: { label: "Round of 32", kind: "LAST_REPORTED" } })
  assert.deepEqual(competitionView(competition(143, "Cup", []), []), { kind: "UNAVAILABLE" })
})

test("rejects duplicate matches, duplicate competition snapshots and another club's fixture", () => {
  const cup = competition(143, "Cup", [match(20, "2026-12-20T18:00:00Z", "Round of 32", "NS")])
  assert.throws(() => clubSchedule(1, [cup, cup]), /CLUB_COMPETITION_INVALID/)
  assert.throws(() => clubSchedule(1, [cup, competition(140, "League", [cup.fixtures[0]])]), /CLUB_FIXTURE_IDENTITY_INVALID/)
  assert.throws(() => clubSchedule(3, [cup]), /CLUB_FIXTURE_IDENTITY_INVALID/)
})
