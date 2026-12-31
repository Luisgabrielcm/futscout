import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cache} from 'react'
import identities from '../../../lib/data/clubCompetitionIdentities.json'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import * as identity from '../../../lib/clubCountryIdentity'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

function fixture(){
  const binding=identities.find(row=>row.providerLeagueId===79)!,member=binding.members[0]
  const plan={version:1,season:binding.season,identityBinding:{id:binding.id,hash:competitionHash(binding)},clubs:[{id:member.clubId,eaClubId:member.eaClubId,apiFootballId:member.providerTeamId}]}
  const contentHash=competitionHash(plan)
  return {club:{id:member.clubId,externalId:member.eaClubId,apiFootballId:member.providerTeamId},source:{publicationId:'cp-'+contentHash,manifest:{...plan,contentHash},teams:[{id:member.providerTeamId,country:binding.country.name,national:false,founded:1900,stadium:'Verified stadium'}]}}
}
function reader(sources:unknown[]){
  return loadCatalogModule<typeof import('../../../services/clubCountryRead.server')>('services/clubCountryRead.server.ts',{'server-only':{},react:{cache},'../lib/prisma':{prisma:{$queryRaw:async()=>sources}},'../lib/clubCountryIdentity':identity,'./publicReadProjection.server':{projectPublicRead:()=>{throw Error('UNEXPECTED_DIRECTORY_READ')}}})
}
test('stadium and foundation require the same validated Real identity, not a name match',async()=>{
  const f=fixture();const good=await reader([f.source]).getClubProfileFacts(f.club)
  assert.deepEqual({...good},{founded:1900,stadium:'Verified stadium',stadiumMapUrl:null})
  const bad=await reader([{...f.source,teams:[{...f.source.teams[0],id:999}]}]).getClubProfileFacts(f.club)
  assert.deepEqual({...bad},{founded:null,stadium:null,stadiumMapUrl:null})
})
test('missing, invalid or contradictory metadata remains unknown',async()=>{
  const f=fixture()
  assert.deepEqual({...await reader([]).getClubProfileFacts(f.club)},{founded:null,stadium:null,stadiumMapUrl:null})
  const invalid={...f.source,teams:[{...f.source.teams[0],founded:9999,stadium:''}]}
  assert.deepEqual({...await reader([invalid]).getClubProfileFacts(f.club)},{founded:null,stadium:null,stadiumMapUrl:null})
  const changed={...f.source,teams:[{...f.source.teams[0],founded:1901,stadium:'Other stadium'}]}
  assert.deepEqual({...await reader([f.source,changed]).getClubProfileFacts(f.club)},{founded:null,stadium:null,stadiumMapUrl:null})
})

test('Maps uses the city from the same authenticated venue and withholds conflicting cities',async()=>{
 const f=fixture();const source={...f.source,teams:[{...f.source.teams[0],city:'Verified city'}]}
 const facts=await reader([source]).getClubProfileFacts(f.club)
 assert.equal(new URL(facts.stadiumMapUrl!).searchParams.get('query'),'Verified stadium, Verified city, '+f.source.teams[0].country)
 const conflicting={...source,teams:[{...source.teams[0],city:'Other city'}]}
 assert.equal((await reader([source,conflicting]).getClubProfileFacts(f.club)).stadiumMapUrl,null)
})

test('a Real name is projected only from the same proven team and is not inferred from a Game alias',async()=>{
 const f=fixture(),source={...f.source,teams:[{...f.source.teams[0],name:'Verified real counterpart'}]}
 assert.equal((await reader([source]).getClubProfileFacts(f.club)).realName,'Verified real counterpart')
 assert.equal((await reader([{...source,teams:[{...source.teams[0],id:999}]}]).getClubProfileFacts(f.club)).realName,undefined)
 const conflicting={...source,teams:[{...source.teams[0],name:'Different counterpart'}]}
 assert.equal((await reader([source,conflicting]).getClubProfileFacts(f.club)).realName,undefined)
})
