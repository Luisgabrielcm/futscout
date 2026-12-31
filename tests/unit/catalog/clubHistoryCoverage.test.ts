import assert from 'node:assert/strict'
import {test} from 'node:test'
import {clubHistoryCoverage} from '../../../lib/clubHistoryCoverage'
import {gamePublicClubIds} from '../../../lib/gamePublicClubDirectory'
import admissions from '../../../lib/data/clubRealTeamIdentities.json'
import applicability from '../../../lib/data/clubRealApplicability.json'

test('coverage accounts for every public EA club ID without equating missing proof to zero titles',()=>{
  const publicIds=gamePublicClubIds(null)
  assert(publicIds.length>0)
  const report=clubHistoryCoverage(publicIds,[],[])
  assert.equal(report.total,publicIds.length)
  assert.equal(report.missingCatalog,publicIds.length)
  assert.equal(report.withoutTitleProof,publicIds.length)
  assert.equal(report.rows.length,publicIds.length)
  assert(report.rows.every(row=>row.verifiedTitleRecords===0&&row.clubId===null))
})

test('coverage uses admitted Real identities and isolates changed catalogue bindings',()=>{
  const admission=admissions.find(row=>row.expectedCatalogApiFootballId===null)!
  assert(admission)
  const club={id:admission.clubId,externalId:admission.eaClubId,slug:admission.slug,name:admission.providerName,
    leagueId:admission.expectedCatalogLeagueId,apiFootballId:admission.expectedCatalogApiFootballId}
  const verified=clubHistoryCoverage([club.externalId],[club],[])
  assert.equal(verified.missingRealIdentity,0)
  assert.equal(verified.rows[0].realProviderTeamId,admission.providerTeamId)
  assert.equal(verified.rows[0].identityReason,'VERIFIED_MAPPING')
  const changed=clubHistoryCoverage([club.externalId],[{...club,leagueId:'different-league'}],[])
  assert.equal(changed.missingRealIdentity,1)
  assert.equal(changed.rows[0].identityReason,'IDENTITY_CHANGED')
  assert.equal(changed.rows[0].realProviderTeamId,null)
})

test('only explicitly reviewed Game-only clubs are exempt from Real identity review',()=>{
  const row=applicability[0]
  const club={id:row.clubId,externalId:row.eaClubId,slug:row.slug,name:'Reviewed Game identity',apiFootballId:row.expectedCatalogApiFootballId}
  const report=clubHistoryCoverage([club.externalId,'unmapped'],[club],[])
  assert.equal(report.gameOnlyClubs,1)
  assert.equal(report.missingRealIdentity,1)
  assert.equal(report.rows[0].realApplicability,'GAME_ONLY')
  assert.equal(report.rows[1].realApplicability,'REVIEW_REQUIRED')
})

test('coverage deduplicates published title records and keeps runner-ups separate',()=>{
  const clubs=[
    {id:'v',externalId:'483',name:'Villarreal CF',slug:'villarreal-cf',apiFootballId:1},
    {id:'b',externalId:'1943',name:'AFC Bournemouth',slug:'afc-bournemouth',apiFootballId:null},
  ]
  const report=clubHistoryCoverage(['483','1943','unmapped'],clubs,[
    {clubId:'v',achievementKey:'honour',result:'CHAMPION'},
    {clubId:'v',achievementKey:'honour',result:'CHAMPION'},
    {clubId:'v',achievementKey:'runner',result:'RUNNER_UP'},
  ])
  assert.deepEqual(report.rows.map(row=>[row.verifiedTitleRecords,row.verifiedRunnerUpRecords]),[[1,1],[0,0],[0,0]])
  assert.equal(report.missingCatalog,1)
  assert.equal(report.missingRealIdentity,2)
  assert(report.rows[0].reviewedCampaigns>0)
  assert(report.rows[1].reviewedCampaigns>0)
  assert.equal(report.rows[2].reviewedCampaigns,0)
  assert.throws(()=>clubHistoryCoverage(['483','483'],clubs,[]),/DUPLICATE_PUBLIC_ID/)
  assert.throws(()=>clubHistoryCoverage(['483'],[clubs[0],clubs[0]],[]),/DUPLICATE_CATALOG_IDENTITY/)
  assert.throws(()=>clubHistoryCoverage(['483'],clubs,[{clubId:'unknown',achievementKey:'x',result:'CHAMPION'}]),/INVALID_TROPHY_PROJECTION/)
})
