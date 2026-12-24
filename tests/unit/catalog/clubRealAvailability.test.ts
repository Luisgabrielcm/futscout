import test from 'node:test'
import assert from 'node:assert/strict'
import {clubRealUnavailableText} from '../../../lib/clubRealAvailability'
import {realCompetitionLeagueForClub} from '../../../lib/clubCompetitionIdentity'
import {realTeamProviderId} from '../../../lib/clubRealTeamIdentity'
import admissions from '../../../lib/data/clubRealTeamIdentities.json'
test('past Brazilian edition routes to its admitted Real league without changing the stored Game identity',()=>{const row=admissions.find(r=>r.eaClubId==='1598')!,club={id:row.clubId,slug:row.slug,externalId:row.eaClubId,apiFootballId:row.expectedCatalogApiFootballId,leagueId:row.expectedCatalogLeagueId};assert.equal(realCompetitionLeagueForClub(club.id,realTeamProviderId(club)!,club.leagueId,new Date('2026-12-24T00:00:00Z')),'real-competition-api-football-71');assert.notEqual(club.leagueId,'real-competition-api-football-71')})
for(const locale of ['pt','en'] as const)test(`explicit absence in ${locale} never fabricates a zero standing or fictional identity`,()=>{for(const id of ['1cf11f0f-60fe-483c-ae2e-5be8c64bc4f5','cmt9d64k404qrukuciefnks2l','cmtafm5ob098u9gucdbf2zysj']){const text=clubRealUnavailableText(id,locale);assert(text.length>25);assert(!/\b0\b|fictional|fictício|relegated|rebaixado/i.test(text))}})
