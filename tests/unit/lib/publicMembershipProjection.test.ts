import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jointFixture,freeAgentFixture,city,benfica} from '../../fixtures/jointTransfer'
import {projectionFixture} from '../../fixtures/realGameProjection'
import {assessRealGameProjection} from '../../../lib/realGameProjection'
import {jointTransferViews} from '../../../lib/jointTransferContexts'
import {directoryJointSelection} from '../../../lib/publicMembershipProjection'
import {jointCatalogFilter,jointDirectoryCatalogFilter} from '../../../lib/jointTransferCatalog'
import type {GetPlayersParams} from '../../../lib/playerCatalogParams'

test('public membership scalars reproduce the original filter predicates, SQL and parameter ordering',()=>{
  const projected=projectionFixture('800001'),date='2026-11-17'
  projected.candidate.jointTransfer.futscoutProjection=assessRealGameProjection(projected.candidate,projected.eligibility,projected.movement,date)
  const expired=jointFixture('276529');expired.jointTransfer.real!.loan={...expired.jointTransfer.real!.loan!,endsAt:'2026-11-16'}
  const pairs=[jointFixture(),freeAgentFixture(),projected.candidate,expired].map(payload=>({payload,
    views:jointTransferViews(payload,date,payload.jointTransfer.futscoutProjection?'FUTSCOUT_PROJECTED':'EA_SNAPSHOT')}))
  const rows=pairs.map(directoryJointSelection)
  assert.doesNotMatch(JSON.stringify(rows),/evidenceHash|sourceUrl|snapshot|history|example\.invalid/)
  for(const context of ['GAME','REAL'] as const)for(const extra of [
    {},{search:'Manchester'},{search:'Benfica'},{search:'Brasil'},
    {currentClub:city.id,league:city.league!.slug!},{currentClub:benfica.id},{parentClub:city.id},
    ...['CLUB','FREE_AGENT','LOAN','UNKNOWN'].map(clubState=>({clubState})),{nationalTeam:'1370'},
  ])for(const publicSearch of [false,true]){
    const params={membershipContext:context,...extra} as GetPlayersParams
    const source=pairs.filter(pair=>context==='GAME'?pair.views.game:pair.views.real)
    const projections=new Set(source.filter(s=>s.views.game?.displayContext==='FUTSCOUT_PROJECTED').map(s=>s.payload.eaPlayerId))
    const pending=new Set(source.filter(s=>s.views.game?.loanStatus==='PENDING_VERIFICATION').map(s=>s.payload.eaPlayerId))
    const loans=new Set(source.filter(s=>{const v=context==='GAME'?s.views.game:s.views.real;return v?.loanStatus==='ACTIVE'||v?.loanStatus==='ACTIVE_IN_SNAPSHOT'}).map(s=>s.payload.eaPlayerId))
    const before=jointCatalogFilter(source.map(s=>s.payload),params,{publicSearch},projections,pending,loans)
    const after=jointDirectoryCatalogFilter(rows,params,{publicSearch})
    assert.deepEqual(after.where,before.where);assert.deepEqual(after.sql.strings,before.sql.strings);assert.deepEqual(after.sql.values,before.sql.values)
  }
})
