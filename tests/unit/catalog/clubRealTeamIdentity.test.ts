import test from 'node:test'
import assert from 'node:assert/strict'
import admissions from '../../../lib/data/clubRealTeamIdentities.json'
import bindings from '../../../lib/data/clubCompetitionIdentities.json'
import {realTeamProviderId} from '../../../lib/clubRealTeamIdentity'
import {approvedCompetitionIdentity,sameCompetitionClub} from '../../../lib/clubCompetitionIdentity'
for(const row of admissions){test(`Real-only ${row.eaClubId} pins every catalogue identity field`,()=>{const club={id:row.clubId,slug:row.slug,externalId:row.eaClubId,leagueId:row.expectedCatalogLeagueId,apiFootballId:row.expectedCatalogApiFootballId};const before=JSON.stringify(club);assert.equal(realTeamProviderId(club,2026),row.providerTeamId);assert.equal(JSON.stringify(club),before);for(const patch of [{slug:club.slug+'-unexpected'},{externalId:'changed'},{leagueId:'changed'},{apiFootballId:999999}])assert.throws(()=>realTeamProviderId({...club,...patch},2026),/REAL_TEAM_CATALOGUE_IDENTITY_CHANGED/);const historical=bindings.find(r=>r.providerLeagueId===row.providerLeagueId)!;const binding=approvedCompetitionIdentity(historical.leagueId,row.providerLeagueId,2026);assert(binding&&sameCompetitionClub(binding,club));assert.equal(realTeamProviderId(club,2025),club.apiFootballId)})}
test('absence of an admitted identity never invents a provider ID',()=>{assert.equal(realTeamProviderId({id:'unverified',slug:'same-name',apiFootballId:null}),null)})
