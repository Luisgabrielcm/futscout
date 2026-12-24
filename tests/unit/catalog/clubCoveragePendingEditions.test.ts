import history from '../../fixtures/clubOriginalPendingIdentityRefs.json'
import test from "node:test"
import assert from "node:assert/strict"
import policies from "../../../lib/data/clubCompetitionIdentities.json"
import { assertCompetitionIdentity, sameCompetitionClub, realCompetitionLeagueForClub } from "../../../lib/clubCompetitionIdentity"
import { registerNewRealCompetitionIdentity } from "../../../services/clubCompetitionIdentityRegistration"
import type { CompetitionPlan } from "../../../lib/clubCompetitionPublication"
import type { PoolClient } from "pg"
const added = policies.filter(p => history.ids.includes(p.id) && "newLocalLeague" in p)
test("nine source-ID competitions map exactly 56 clubs without changing catalog leagues", () => {
  assert.equal(added.length, 9)
  assert.equal(added.reduce((n,p)=>n+p.members.length,0),56)
  const seen = new Set<string>()
  for (const p of added) {
    for (const m of p.members) {
      assert(!seen.has(m.clubId)); seen.add(m.clubId)
      const club={id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,leagueId:m.expectedCatalogLeagueId,externalId:m.eaClubId}
      assert(sameCompetitionClub(p,club))
      // The later published Nacional final overlaps this historical broad
      // binding. The current router must fail closed, never choose arbitrarily.
      const current = () => realCompetitionLeagueForClub(club.id,club.apiFootballId,club.leagueId,new Date("2026-12-16T20:00:00Z"))
      if (p.id === 'api-football-239-2026-real-v1' && m.eaClubId === '101100')
        assert.throws(current, /COMPETITION_CLUB_SEASON_AMBIGUOUS/)
      else assert.equal(current(),p.leagueId)
      assert(!sameCompetitionClub(p,{...club,apiFootballId:club.apiFootballId+1000000}))
      assert(!sameCompetitionClub(p,{...club,externalId:"unexpected"}))
    }
    assertCompetitionIdentity(p,{localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds:p.sourceParticipants!.map(t=>t.providerTeamId),clubs:p.members.map(m=>({id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,leagueId:m.expectedCatalogLeagueId,externalId:m.eaClubId}))})
  }
})
test("unapproved source registration stops before any SQL", async()=>{
  const db={query:async()=>{throw Error("SHOULD_NOT_QUERY")}} as unknown as PoolClient
  await assert.rejects(registerNewRealCompetitionIdentity(db,{leagueId:"unapproved",providerLeagueId:9999,season:2026} as CompetitionPlan),/NOT_APPROVED/)
})
