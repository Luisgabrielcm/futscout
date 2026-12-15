import assert from "node:assert/strict"
import test from "node:test"
import { approvedCompetitionIdentity, assertCompetitionIdentity, competitionIdentityByRef, realCompetitionLeagueForClub } from "../../../lib/clubCompetitionIdentity"
const binding = approvedCompetitionIdentity("cmt94rzm4000b5gucw3hp7cx7",140,2026)!
const input = () => ({localCountry:binding.expectedLocalCountry,sourceCountry:"Spain",sourceCountryCode:"ES",teamIds:binding.members.map(m=>m.providerTeamId),clubs:binding.members.map(m=>({id:m.clubId,slug:m.slug,apiFootballId:m.providerTeamId,leagueId:m.expectedCatalogLeagueId,externalId:m.eaClubId}))})
test("versioned country and all 20 exact participant identities; no global reassignment",()=>{
  const ref=assertCompetitionIdentity(binding,input());assert.equal(competitionIdentityByRef(ref)?.members.length,20)
  for(const apiId of [535,544,4665]){const m=binding.members.find(m=>m.providerTeamId===apiId)!;assert.notEqual(m.expectedCatalogLeagueId,binding.leagueId);assert.equal(realCompetitionLeagueForClub(m.clubId,apiId,m.expectedCatalogLeagueId,new Date("2026-12-14")),binding.leagueId)}
  assert.equal(approvedCompetitionIdentity(binding.leagueId,140,2027),null)
  const member=binding.members.find(m=>m.providerTeamId===535)!
  assert.equal(realCompetitionLeagueForClub(member.clubId,535,member.expectedCatalogLeagueId,new Date("2027-08-01")),member.expectedCatalogLeagueId)
})
test("unexpected country, club, EA ID, team ID or participant set remains blocked",()=>{
  for(const mutate of [(v:ReturnType<typeof input>)=>{v.localCountry="unexpected"},(v:ReturnType<typeof input>)=>{v.sourceCountryCode="FR"},(v:ReturnType<typeof input>)=>{v.teamIds.pop()},(v:ReturnType<typeof input>)=>{v.clubs[0].apiFootballId=999},(v:ReturnType<typeof input>)=>{v.clubs[0].externalId="999"},(v:ReturnType<typeof input>)=>{v.clubs[0].slug="unexpected"}]){const v=input();mutate(v);assert.throws(()=>assertCompetitionIdentity(binding,v))}
  assert.throws(()=>competitionIdentityByRef({id:binding.id,hash:"wrong"}))
  assert.equal(realCompetitionLeagueForClub("unrelated",535,"other"),"other")
})
