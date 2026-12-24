import test from "node:test"
import assert from "node:assert/strict"
import { proveFinalLeagueTable } from "../../../lib/clubCompetitionFinality"

const envelope = (response: unknown[]) => ({ response, errors: [], results: response.length, paging: { current: 1, total: 1 } })
const row = (id: number) => ({ team: { id }, goalsDiff: 0, points: 2, all: { played: 2, win: 0, draw: 2, lose: 0, goals: { for: 0, against: 0 } } })
const match = (home: number, away: number, short = "FT") => ({
  fixture: { date: "2027-05-29T18:00:00Z", status: { short } },
  teams: { home: { id: home }, away: { id: away } }, goals: { home: 0, away: 0 },
})
const input = {
  reviewedDoubleRoundRobin: true, sourceCurrent: false, seasonEnd: "2027-05-30",
  observedAt: new Date("2027-06-01T00:00:00Z"), teams: envelope([{ team: { id: 1 } }, { team: { id: 2 } }]),
  fixtures: envelope([match(1, 2), match(2, 1)]),
  standings: envelope([{ league: { standings: [[row(1), row(2)]] } }]),
}
test("requires a finished edition, a complete schedule and matching standings", () => {
  assert(proveFinalLeagueTable(input))
  assert(!proveFinalLeagueTable({ ...input, sourceCurrent: true }))
  assert(!proveFinalLeagueTable({ ...input, reviewedDoubleRoundRobin: false }))
  assert(!proveFinalLeagueTable({ ...input, observedAt: new Date("2027-05-30T12:00:00Z") }))
  assert(!proveFinalLeagueTable({ ...input, fixtures: envelope([match(1, 2), match(2, 1, "PST")]) }))
  const wrong = row(2)
  wrong.all.played = 1
  assert(!proveFinalLeagueTable({ ...input, standings: envelope([{ league: { standings: [[row(1), wrong]] } }]) }))
})
