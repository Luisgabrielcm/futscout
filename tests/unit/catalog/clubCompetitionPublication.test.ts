import assert from "node:assert/strict"
import test from "node:test"
import { competitionCanonical, competitionHash, competitionFresh } from "../../../lib/clubCompetitionIntegrity"
import { prepareCompetitionPublication, validateCompetitionBundle } from "../../../lib/clubCompetitionPublication"
import { readFixtureSnapshot, readStandingsSnapshot } from "../../../lib/clubCompetitionSnapshot"
import { competitionFixture, competitionBundle, envelope } from "../../fixtures/clubCompetition"

test("canonical hash survives JSONB key ordering and uses a bounded freshness window", () => {
  assert.equal(competitionHash({ b: 1, a: [2, 3] }), competitionHash({ a: [2, 3], b: 1 }))
  assert.equal(competitionCanonical({ z: null }), '{"z":null}')
  assert(competitionFresh(new Date("2026-12-14"), new Date("2026-12-15")))
  assert(!competitionFresh(new Date("2026-12-14"), new Date("2026-12-17")))
})
test("requires current season, dates, coverage and exact country", () => {
  for (const mutation of [
    (v: ReturnType<typeof competitionFixture>) => { v.leagueCountry = "Spain" },
    (v: ReturnType<typeof competitionFixture>) => { v.league.response[0].seasons[0].current = false },
    (v: ReturnType<typeof competitionFixture>) => { v.league.response[0].seasons[0].coverage.standings = false },
    (v: ReturnType<typeof competitionFixture>) => { v.league.response[0].seasons[0].end = "2026-01-01" },
  ]) { const v = competitionFixture(); mutation(v); assert.throws(() => prepareCompetitionPublication(v)) }
})
test("allows negative points and repeated team in distinct phases but not duplicate in one phase", () => {
  const v = competitionFixture(), payload = v.standings.response[0]
  payload.league.standings.push([{ ...payload.league.standings[0][0], group: "Final phase" }])
  assert.equal(readStandingsSnapshot(payload, 39, 2026, 33)?.length, 2)
  payload.league.standings[0].push(payload.league.standings[0][0])
  assert.equal(readStandingsSnapshot(payload, 39, 2026, 33), null)
})
test("rejects unknown match status, local timestamp and self-match", () => {
  const v = competitionFixture(), row = v.fixtures.response[0]
  for (const bad of [{ ...row, fixture: { ...row.fixture, status: { short: "INVENTED" } } }, { ...row, fixture: { ...row.fixture, date: "2026-12-14T18:00:00" } }, { ...row, teams: { home: row.teams.home, away: row.teams.home } }]) assert.equal(readFixtureSnapshot([bad],39,2026,33),null)
})
test("digest rejects mutated payload and standings outside participant IDs", () => {
  const bundle = competitionBundle(); bundle.fixtures[0].payload[0] = {}
  assert.throws(() => validateCompetitionBundle(bundle), /BINDING_MISMATCH/)
  const v = competitionFixture(); v.teams = envelope([{ team: { id: 44 } }]) as typeof v.teams
  assert.throws(() => prepareCompetitionPublication(v), /NO_MATCHED_CLUBS/)
})
