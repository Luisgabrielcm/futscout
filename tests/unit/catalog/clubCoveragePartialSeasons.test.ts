import history from '../../fixtures/clubOriginalPartialIdentityRefs.json'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import policies from '../../../lib/data/clubCompetitionIdentities.json'
import { assertCompetitionIdentity, assertCompetitionTeamContexts, type CompetitionIdentity } from '../../../lib/clubCompetitionIdentity'
import { prepareCompetitionPublication, validateCompetitionBundle } from '../../../lib/clubCompetitionPublication'
import { clubCompetitionEdition } from '../../../lib/clubCompetitionEdition'
const partial=policies.filter(p=>history.ids.includes(p.id) && 'sourceParticipants' in p && !('newLocalLeague' in p)) as CompetitionIdentity[]
function mockSource(p:CompetitionIdentity,current=true){
 const participants=p.sourceParticipants!
 const envelope=(response:unknown[])=>({errors:[],results:response.length,paging:{current:1,total:1},response})
 const clubs=p.members.map(m=>({id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,externalId:m.eaClubId,leagueId:m.expectedCatalogLeagueId}))
 const league=envelope([{league:{id:p.providerLeagueId,type:'League'},country:p.country,seasons:[{year:p.season,start:p.seasonStart,end:p.seasonEnd,current,coverage:{standings:true}}]}])
 const teams=envelope(participants.map(t=>({team:{id:t.providerTeamId,name:`Test fixture ${t.providerTeamId}`,country:t.country,national:t.national}})))
 const standings=envelope([{league:{id:p.providerLeagueId,season:p.season,standings:[participants.map((t,i)=>({rank:i+1,team:{id:t.providerTeamId,name:`Test fixture ${t.providerTeamId}`},points:0,goalsDiff:0,all:{played:0,win:0,draw:0,lose:0,goals:{for:0,against:0}}}))]}}])
 return {leagueId:p.leagueId,leagueCountry:p.expectedLocalCountry,providerLeagueId:p.providerLeagueId,season:p.season,fetchedAt:new Date('2026-12-16T15:34:00Z'),historicalIdentityId:p.id,league,teams,standings,fixtures:envelope([]),clubs}
}
test('all 32 complete source sets remain authenticated independently of the 369 locally mapped clubs',()=>{
 assert.equal(partial.length,32);assert.equal(partial.reduce((n,p)=>n+p.members.length,0),369)
 assert.equal(new Set(partial.flatMap(p=>p.members.map(m=>m.clubId))).size,369)
 for(const p of partial){const input=mockSource(p),teamIds=p.sourceParticipants!.map(t=>t.providerTeamId)
  assertCompetitionIdentity(p,{localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds,clubs:input.clubs})
  assertCompetitionTeamContexts(p,input.teams.response as {team:{id:number;country:string;national:boolean}}[])
  assert.throws(()=>assertCompetitionIdentity(p,{localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds:[...teamIds,999999999],clubs:input.clubs}),/PARTICIPANTS_CHANGED/)
  if(p.members.length<teamIds.length)assert.throws(()=>assertCompetitionIdentity(p,{localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds:p.members.map(m=>m.providerTeamId),clubs:input.clubs}),/PARTICIPANTS_CHANGED/)
  assert.throws(()=>assertCompetitionIdentity(p,{localCountry:p.expectedLocalCountry,sourceCountry:p.country.name,sourceCountryCode:p.country.code,teamIds,clubs:input.clubs.slice(1)}),/CLUB_BINDING_CHANGED/)
 }
})
test('cross-country membership is allowed only for the exact source IDs and countries, never generically',()=>{
 const p=partial.find(p=>p.providerLeagueId===40)!,input=mockSource(p),teams=input.teams.response as {team:{id:number;country:string;national:boolean}}[]
 assert(teams.some(t=>t.team.country==='Wales'));assertCompetitionTeamContexts(p,teams)
 const altered=teams.map((t,i)=>i? t : {team:{...t.team,country:'Unexpected'}})
 assert.throws(()=>assertCompetitionTeamContexts(p,altered),/TEAM_CONTEXT_CHANGED/)
 assert.throws(()=>assertCompetitionTeamContexts(p,[...teams,teams[0]]),/TEAM_CONTEXT_CHANGED/)
})
test('source-current civil editions after scheduled end require explicit policy and preserve raw season',()=>{
 const ended=partial.filter(p=>p.allowCurrentAfterSeasonEnd===true);assert.equal(ended.length,7)
 for(const p of ended){const bundle=prepareCompetitionPublication(mockSource(p));validateCompetitionBundle(bundle);assert.equal(bundle.plan.season,2026);assert.equal(bundle.plan.editionState,'SOURCE_CURRENT_AFTER_SCHEDULED_END');assert.equal(clubCompetitionEdition(2026,bundle.plan.seasonStart,bundle.plan.seasonEnd),'2026');assert.throws(()=>prepareCompetitionPublication(mockSource(p,false)),/CURRENT_SEASON_COVERAGE_UNVERIFIED/)}
 const p=partial.find(p=>p.providerLeagueId===40)!,input=mockSource(p);(input.league.response[0] as {seasons:{end:string}[]}).seasons[0].end='2026-12-15';assert.throws(()=>prepareCompetitionPublication(input),/CURRENT_SEASON_COVERAGE_UNVERIFIED/)
})
test('edition presentation uses confirmed source dates, rejects fabricated dates and keeps Game/player labels untouched',()=>{
 assert.equal(clubCompetitionEdition(2026,'2026-08-07','2027-05-23'),'2026/27')
 assert.equal(clubCompetitionEdition(2026,'2026-02-21','2026-12-19'),'2026')
 for(const dates of [['2026-02-31','2026-12-19'],['2026-02-21','2028-12-19'],['2025-08-07','2027-05-23']])assert.throws(()=>clubCompetitionEdition(2026,...dates as [string,string]),/EDITION_DATES_INVALID/)
 const standings=fs.readFileSync('app/components/ClubRealCompetition.tsx','utf8'),selector=fs.readFileSync('app/components/ClubMultiCompetition.tsx','utf8'),reader=fs.readFileSync('services/clubRealSeasonRead.server.ts','utf8')
 assert(standings.includes('data.edition ?? realSeasonLabel'))
 assert(selector.includes('edition: competition.edition'))
 assert(reader.includes('edition: base.edition'))
})
