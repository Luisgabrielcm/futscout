import assert from "node:assert/strict"
import test from "node:test"
import { clubCoverageInventory } from "../../../lib/clubCoverageInventory"

const fixture = { clubs: [
  { id: "a", slug: "club-a", leagueId: "la", competitionLeagueId: "la", apiFootballId: 1 },
  { id: "b", slug: "club-b", leagueId: "la", competitionLeagueId: "la", apiFootballId: 2 },
  { id: "c", slug: "club-c", leagueId: "lb", competitionLeagueId: "lb", apiFootballId: null },
], leagues: [
  { id: "la", slug: "league-a", name: "League A", country: "A" },
  { id: "lb", slug: "league-b", name: "League B", country: "B" },
], verifiedLeagueIds: [{ leagueId: "la", providerLeagueId: 140 }],
primaryPointers: [{ leagueId: "la", publicationId: "pub", members: [{ id: "a", apiFootballId: 1 }] }],
extraPointers: [{ clubId: "a", season: 2026, publicationId: "extra" }] }

test("shows pointer candidates separately from missing club and league identities", () => {
  const rows = clubCoverageInventory(fixture)
  assert.deepEqual(rows.map(row => [row.league.slug, row.publicClubs, row.missingTeamId, row.primaryPointerCandidates]),
    [["league-a", 2, 0, 1], ["league-b", 1, 1, 0]])
  assert.deepEqual(rows[0].clubs[0].extraPointerSeasons, [2026])
  assert.equal(rows[0].clubs[1].primaryPointerCandidate, false)
  assert.equal(rows[1].clubs[0].leagueIdentityPresent, false)
})

test("never treats a pointer for a different API team as a covered club", () => {
  const rows = clubCoverageInventory({ ...fixture, primaryPointers: [{ leagueId: "la", publicationId: "pub", members: [{ id: "a", apiFootballId: 9 }] }] })
  assert.equal(rows[0].primaryPointerCandidates, 0)
})

test("counts a published season association without changing the catalog league", () => {
  const rows = clubCoverageInventory({ ...fixture, clubs: [
    { id: "a", slug: "club-a", leagueId: "lb", competitionLeagueId: "la", apiFootballId: 1 },
  ] })
  assert.equal(rows[0].league.slug, "league-b")
  assert.equal(rows[0].primaryPointerCandidates, 1)
  assert.equal(rows[0].clubs[0].competitionLeagueId, "la")
})

test("rejects duplicate identity rows and clubs without a league", () => {
  assert.throws(() => clubCoverageInventory({ ...fixture, verifiedLeagueIds: [...fixture.verifiedLeagueIds, ...fixture.verifiedLeagueIds] }), /DUPLICATE/)
  assert.throws(() => clubCoverageInventory({ ...fixture, clubs: [{ id: "z", slug: "z", leagueId: "missing", competitionLeagueId: "missing", apiFootballId: 3 }] }), /LEAGUE_MISSING/)
})
