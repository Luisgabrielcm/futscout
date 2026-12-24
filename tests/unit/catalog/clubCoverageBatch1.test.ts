import test from 'node:test'
import assert from 'node:assert/strict'
import policies from '../../../lib/data/clubCompetitionIdentities.json'
import { approvedCompetitionIdentity, assertCompetitionIdentity } from '../../../lib/clubCompetitionIdentity'
import { competitionHash } from '../../../lib/clubCompetitionIntegrity'
const ids=[39,78,79,61,41]
for(const id of ids)test(`coverage league ${id}: exact season, country, EA/team and catalog binding`,()=>{
 const p=policies.find(p=>p.providerLeagueId===id&&p.season===2026)!
 assert(p)
 assert.equal(approvedCompetitionIdentity(p.leagueId,id,2025),null)
 const clubs=p.members.map(m=>({id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,externalId:m.eaClubId,leagueId:m.expectedCatalogLeagueId}))
 const input={localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds:p.members.map(m=>m.providerTeamId),clubs}
 assert.equal(assertCompetitionIdentity(p,input).hash,competitionHash(p))
 assert.throws(()=>assertCompetitionIdentity(p,{...input,sourceCountry:'Unexpected'}),/COUNTRY_BINDING_CHANGED/)
 assert.throws(()=>assertCompetitionIdentity(p,{...input,teamIds:[...input.teamIds,999999999]}),/PARTICIPANTS_CHANGED/)
 for(const key of ['externalId','slug','leagueId','apiFootballId'] as const){const changed={...clubs[0],[key]:key==='apiFootballId'?999999999:'unexpected'};assert.throws(()=>assertCompetitionIdentity(p,{...input,clubs:[changed,...clubs.slice(1)]}),/CLUB_BINDING_CHANGED/)}
})
test('98 new members are unique and the shipped LaLiga policy stays byte canonical identical',()=>{
 const selected=policies.filter(p=>ids.includes(p.providerLeagueId))
 assert.equal(selected.reduce((n,p)=>n+p.members.length,0),98)
 assert.equal(new Set(selected.flatMap(p=>p.members.map(m=>m.clubId))).size,98)
 assert.equal(competitionHash(policies.find(p=>p.providerLeagueId===140)),'b8e4483546a03e05cf88eac9a538b15754e9b94bfe7ee971131587b8015d3231')
})
