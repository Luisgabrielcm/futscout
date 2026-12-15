import assert from "node:assert/strict"
import test from "node:test"
import { readFixtureSnapshot, readStandingsSnapshot } from "../../../lib/clubCompetitionSnapshot"

const standing = { league: { id: 39, season: 2026, standings: [[
  { rank: 1, team: { id: 33, name: "A" }, points: 12, goalsDiff: 5,
    all: { played: 5, win: 4, draw: 0, lose: 1, goals: { for: 9, against: 4 } } },
]] } }

test("requires exact league, season and team in standings", () => {
  assert.equal(readStandingsSnapshot(standing, 39, 2026, 33)?.[0].rows[0].points, 12)
  assert.equal(readStandingsSnapshot(standing, 40, 2026, 33), null)
  assert.equal(readStandingsSnapshot(standing, 39, 2025, 33), null)
  assert.equal(readStandingsSnapshot(standing, 39, 2026, 34), null)
  assert.equal(readStandingsSnapshot({ league: { ...standing.league, standings: [[standing.league.standings[0][0], standing.league.standings[0][0]]] } }, 39, 2026, 33), null)
})

const fixtures = [{ league: { id: 39, season: 2026 }, fixture: { id: 101, date: "2026-12-20T18:00:00Z", status: { short: "NS" } },
  teams: { home: { id: 33, name: "A" }, away: { id: 44, name: "B" } }, goals: { home: null, away: null } }]

test("rejects a different team's fixtures, league, season or duplicate match", () => {
  assert.equal(readFixtureSnapshot(fixtures, 39, 2026, 33)?.[0].home, "A")
  assert.equal(readFixtureSnapshot(fixtures, 40, 2026, 33), null)
  assert.equal(readFixtureSnapshot(fixtures, 39, 2025, 33), null)
  assert.equal(readFixtureSnapshot(fixtures, 39, 2026, 55), null)
  assert.equal(readFixtureSnapshot([...fixtures, ...fixtures], 39, 2026, 33), null)
})
