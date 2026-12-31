import assert from 'node:assert/strict'
import {test} from 'node:test'
import {clubHistoryCoverage} from '../../../lib/clubHistoryCoverage'
import {gamePublicClubIds} from '../../../lib/gamePublicClubDirectory'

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

test('coverage deduplicates published title records and keeps runner-ups separate',()=>{
  const clubs=[
    {id:'v',externalId:'483',name:'Villarreal CF',slug:'villarreal-cf',apiFootballId:533},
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
