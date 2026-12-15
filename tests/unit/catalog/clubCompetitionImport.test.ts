import assert from "node:assert/strict"
import test from "node:test"
import { prepareClubCompetition } from "../../../lib/clubCompetitionImport"
import { fetchClubCompetitionSource, parseAuditArgs } from "../../../scripts/auditClubCompetitionSource"

const envelope = (response: unknown[]) => ({ errors: [], results: response.length, paging: { current: 1, total: 1 }, response })
const row = (id: number) => ({ rank: 1, team: { id, name: "A" }, points: 12, goalsDiff: 5,
  all: { played: 5, win: 4, draw: 0, lose: 1, goals: { for: 9, against: 4 } } })
const fixture = { league: { id: 39, season: 2026 }, fixture: { id: 101, date: "2026-12-20T18:00:00Z", status: { short: "NS" } },
  teams: { home: { id: 33, name: "A" }, away: { id: 44, name: "B" } }, goals: { home: null, away: null } }
const input = () => ({ providerLeagueId: 39, season: 2026,
  league: envelope([{ league: { id: 39, type: "League" }, seasons: [{ year: 2026 }] }]),
  teams: envelope([{ team: { id: 33 } }, { team: { id: 44 } }]),
  standings: envelope([{ league: { id: 39, season: 2026, standings: [[row(33), { ...row(44), rank: 2 }]] } }]),
  fixtures: envelope([fixture]),
  clubs: [{ id: "club-a", slug: "a", apiFootballId: 33 }, { id: "club-x", slug: "x", apiFootballId: 55 }] })

test("prepares only season members and deterministic per-club evidence", () => {
  const result = prepareClubCompetition(input())
  assert.equal(result.eligibleCount, 1)
  assert.equal(result.excludedCount, 1)
  assert.equal(result.fixtures[0].payload.length, 1)
  assert.equal(result.standings.contentHash, prepareClubCompetition(input()).standings.contentHash)
})

test("fails closed on mismatched season, team, duplicate fixture and partial response", () => {
  const cases = [
    () => ({ ...input(), league: envelope([{ league: { id: 39, type: "League" }, seasons: [{ year: 2025 }] }]) }),
    () => ({ ...input(), standings: envelope([{ league: { id: 40, season: 2026, standings: [[row(33)]] } }]) }),
    () => ({ ...input(), fixtures: envelope([fixture, fixture]) }),
    () => ({ ...input(), teams: { ...input().teams, errors: { limit: "exceeded" } } }),
    () => ({ ...input(), fixtures: { ...input().fixtures, paging: { current: 1, total: 2 } } }),
  ]
  for (const altered of cases) assert.throws(() => prepareClubCompetition(altered()))
})

test("source audit limits calls and stops on rate limit", async () => {
  assert.deepEqual(parseAuditArgs(["--league", "premier-league", "--season", "2026"]), { slug: "premier-league", season: 2026 })
  assert.throws(() => parseAuditArgs(["--league", "x", "--season", "2026", "--publish"]))
  const urls: string[] = []
  const transport = async (url: string) => { urls.push(url); return { status: urls.length === 2 ? 429 : 200, json: async () => envelope([]) } as Response }
  await assert.rejects(fetchClubCompetitionSource("test", 39, 2026, transport as typeof fetch), /API_FOOTBALL_RATE_LIMIT/)
  assert.equal(urls.length, 2)
  assert.match(urls[0], /\/leagues\?id=39&season=2026/)
})
