import assert from 'node:assert/strict'
import test from 'node:test'
import bindings from '../../../lib/data/clubCompetitionIdentities.json'
import {approvedCompetitionIdentity,assertCompetitionIdentity,competitionIdentityByRef,realCompetitionLeagueForClub} from '../../../lib/clubCompetitionIdentity'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'

const old=bindings.find(x=>x.id==='api-football-88-2026-real-v1')!
const current=approvedCompetitionIdentity(old.leagueId,88,2026,'api-football-88-2026-real-v2')!
test('Eredivisie v2 extends ten exact public identities, retaining the immutable v1 reference',()=>{
 assert.equal(current.id,'api-football-88-2026-real-v2')
 assert.equal(old.members.length,1); assert.equal(current.members.length,11)
 assert.equal(current.sourceParticipants?.length,18)
 assert.deepEqual(current.members.filter(x=>old.members.some(y=>y.clubId===x.clubId)),old.members)
 assert.equal(approvedCompetitionIdentity(old.leagueId,88,2026,old.id),old)
 assert.equal(competitionIdentityByRef({id:old.id,hash:competitionHash(old)}),old)
 assert.equal(competitionIdentityByRef({id:current.id,hash:competitionHash(current)}),current)
 for(const m of current.members){assert.equal(realCompetitionLeagueForClub(m.clubId,m.providerTeamId,m.expectedCatalogLeagueId,new Date('2026-12-22')),current.leagueId)}
})
test('every member requires its own EA, provider, slug and Game league identity; all 18 participants remain required',()=>{
 const input=()=>({localCountry:current.expectedLocalCountry,sourceCountry:current.country.name,sourceCountryCode:current.country.code,teamIds:current.sourceParticipants!.map(x=>x.providerTeamId),clubs:current.members.map(m=>({id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,externalId:m.eaClubId,leagueId:m.expectedCatalogLeagueId}))})
 assert.equal(assertCompetitionIdentity(current,input()).hash,competitionHash(current))
 for(let i=0;i<current.members.length;i++)for(const field of ['id','slug','apiFootballId','externalId','leagueId'] as const){const value=input();Object.assign(value.clubs[i],{[field]:field==='apiFootballId'?-1:'unexpected'});assert.throws(()=>assertCompetitionIdentity(current,value),/COMPETITION_CLUB_BINDING_CHANGED/)}
 const missing=input();missing.teamIds.pop();assert.throws(()=>assertCompetitionIdentity(current,missing),/COMPETITION_PARTICIPANTS_CHANGED/)
 assert.equal(realCompetitionLeagueForClub('uncatalogued',194,'unchanged',new Date('2026-12-22')),'unchanged')
 assert.throws(()=>competitionIdentityByRef({id:current.id,hash:'altered'}),/COMPETITION_IDENTITY_VERSION_CHANGED/)
})
