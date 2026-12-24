import test from 'node:test'
import assert from 'node:assert/strict'
import history from '../../fixtures/clubRealIdentityHistory.json'
import bindings from '../../../lib/data/clubCompetitionIdentities.json'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {competitionIdentityForClubs} from '../../../lib/clubCompetitionIdentity'
import {realTeamProviderId} from '../../../lib/clubRealTeamIdentity'
import teams from '../../../lib/data/clubRealTeamIdentities.json'
test('all previously published identity objects retain their original canonical hashes',()=>{for(const row of history){const actual=bindings.find(b=>b.id===row.id);assert(actual,row.id);assert.equal(competitionHash(actual),row.hash,row.id)}})
test('renewal cannot expand an authenticated member set, including null legacy provider fields',()=>{for(const row of teams){const candidates=bindings.filter(b=>b.providerLeagueId===row.providerLeagueId),latest=candidates.at(-1)!;const clubs=latest.members.map(m=>{const real=teams.find(t=>t.clubId===m.clubId);return {id:m.clubId,slug:m.slug,externalId:m.eaClubId,leagueId:m.expectedCatalogLeagueId,apiFootballId:real?real.expectedCatalogApiFootballId:m.providerTeamId}});const input={leagueId:latest.leagueId,providerLeagueId:latest.providerLeagueId,season:latest.season,leagueCountry:latest.expectedLocalCountry,clubs};assert.equal(competitionIdentityForClubs(input).id,latest.id);assert.throws(()=>competitionIdentityForClubs({...input,clubs:[...clubs,clubs[0]]}),/DUPLICATE/);const changed=clubs.map(c=>c.id===row.clubId?{...c,externalId:'unexpected'}:c);assert.throws(()=>competitionIdentityForClubs({...input,clubs:changed}));assert.equal(realTeamProviderId(clubs.find(c=>c.id===row.clubId)!),row.providerTeamId)}})
