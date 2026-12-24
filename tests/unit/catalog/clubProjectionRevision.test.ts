import assert from "node:assert/strict"
import test from "node:test"
import type { Prisma } from "../../../app/generated/prisma/client"
import { prepareCompetitionPublication } from "../../../lib/clubCompetitionPublication"
import { readPublishedClubCompetition } from "../../../services/clubCompetitionProjection"
import { competitionFixture } from "../../fixtures/clubCompetition"

test("club projection follows publication and rollback, checks live identity and expires at the source limit", async () => {
  const input = competitionFixture()
  const previous = prepareCompetitionPublication(structuredClone(input))
  input.fixtures.response[0].fixture.id += 1
  const next = prepareCompetitionPublication(input)
  const now = new Date(previous.plan.fetchedAt)
  const leagueId = previous.plan.leagueId
  const member = previous.plan.clubs[0]
  let selected = previous
  let revision = 1
  let identities = [String(previous.plan.providerLeagueId)]
  let reads = 0
  const tx = {
    $queryRaw: async () => [{
      publicationId: "cp-" + selected.plan.contentHash, revision, identities,
      club: { ...member, leagueId, eaImportVisibility: "PUBLIC" },
      league: { id: leagueId, name: "League", slug: "league", country: selected.plan.leagueCountry },
    }],
    clubCompetitionPublication: {
      findUnique: async () => {
        reads++
        return { id: "cp-" + selected.plan.contentHash, leagueId, manifest: selected.plan }
      },
    },
    leagueStandingsSnapshot: {
      findUnique: async () => ({
        leagueId, publishedAt: now, provider: "API_FOOTBALL", providerLeagueId: selected.plan.providerLeagueId,
        season: selected.plan.season, contentHash: selected.plan.standingsHash, payload: selected.standings,
      }),
    },
    clubFixtureSnapshot: {
      findUnique: async () => ({
        clubId: member.id, publishedAt: now, provider: "API_FOOTBALL", providerLeagueId: selected.plan.providerLeagueId,
        season: selected.plan.season, providerTeamId: member.apiFootballId, contentHash: selected.plan.clubs[0].fixtureHash,
        payload: selected.fixtures[0].payload,
      }),
    },
  } as unknown as Prisma.TransactionClient
  const read = (at = now) => readPublishedClubCompetition(tx, leagueId, member.id, member.apiFootballId, at)
  const original = await read()
  assert(original?.fixtures.length)
  assert.deepEqual(await read(), original)
  assert.equal(reads, 1)
  selected = next
  revision++
  assert.notEqual((await read())?.fixtures[0].id, original.fixtures[0].id)
  selected = previous
  revision++
  assert.deepEqual(await read(), original)
  assert.equal(reads, 3)
  assert.equal(await read(new Date(now.getTime() + 49 * 60 * 60 * 1000)), null)
  identities = ["999999"]
  assert.equal(await read(), null)
})
