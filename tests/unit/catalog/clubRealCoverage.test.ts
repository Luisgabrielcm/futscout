import assert from "node:assert/strict"
import test from "node:test"
import { summarizeClubRealCoverage } from "../../../lib/clubRealCoverage"

test("counts provider team identities without inventing a league-season binding", () => {
  const result = summarizeClubRealCoverage([
    { id: "b", slug: "club-b", apiFootballId: null, league: { id: "l", slug: "league" } },
    { id: "a", slug: "club-a", apiFootballId: 42, league: { id: "l", slug: "league" } },
    { id: "c", slug: "club-c", apiFootballId: 0, league: { id: "m", slug: "other" } },
  ])
  assert.equal(result.publicClubs, 3)
  assert.equal(result.withProviderTeamId, 1)
  assert.deepEqual(result.missingTeamIds, ["club-b", "club-c"])
  assert.deepEqual(result.leagues, [
    { id: "l", slug: "league", clubs: 2, withProviderTeamId: 1 },
    { id: "m", slug: "other", clubs: 1, withProviderTeamId: 0 },
  ])
  assert.equal(result.verifiedLeagueSeasonBindings, 0)
})
