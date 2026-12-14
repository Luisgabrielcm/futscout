import { test } from 'node:test'
import assert from 'node:assert/strict'
import scope from '../lib/economicData/ownerEconomicCompletionScope.json'
import { permitsExactMarketSupersession, readCompletionClause } from '../lib/economicData/ownerEconomicCompletion'
import { approvedReviewReferences } from '../lib/economicData/publicationHolds'

test('only two exact owner-authorized Current transitions are eligible', () => {
  assert.equal(scope.marketResolutions.length, 2)
  for (const r of scope.marketResolutions) {
    const args = [r.playerId,r.eaId,r.priorCurrentHash,r.priorObservationId,r.priorRevision,r.newHash] as const
    assert.equal(permitsExactMarketSupersession(...args), true)
    assert.equal(permitsExactMarketSupersession(r.playerId,'999',...args.slice(2) as [string,string,number,string]), false)
    assert.equal(permitsExactMarketSupersession(r.playerId,r.eaId,r.priorCurrentHash,r.priorObservationId,r.priorRevision+1,r.newHash), false)
    assert.equal(permitsExactMarketSupersession(r.playerId,r.eaId,r.priorCurrentHash,r.priorObservationId,r.priorRevision,r.priorCurrentHash), false)
    assert(approvedReviewReferences.some(x => x.playerId === r.playerId && x.contentHash === r.newHash))
  }
})

test('49 external clauses preserve currency, provenance and exact identity/context bindings', () => {
  const legacy = scope.gameClauseReferences.filter(r => r.sourceContext === 'REAL')
  assert.equal(legacy.length,49)
  assert.equal(new Set(legacy.map(r=>r.playerId)).size,49)
  for (const r of legacy) {
    const player={id:r.playerId,externalId:r.eaId,dateOfBirth:new Date(r.birthDate),clubId:r.legacyClubId}
    const pin=r.clubSelection??undefined
    const value=readCompletionClause(player,r.nativeContractYear,pin)
    assert.equal(value?.amount,Number(r.amount));assert.equal(value?.currency,r.currency)
    assert.equal(value?.reference.verifiedRealContract,false)
    assert.equal(readCompletionClause({...player,externalId:'999'},r.nativeContractYear,pin),undefined)
    assert.equal(readCompletionClause({...player,dateOfBirth:new Date('1900-01-01')},r.nativeContractYear,pin),undefined)
    assert.equal(readCompletionClause(player,r.nativeContractYear+1,pin),undefined)
    if(pin) assert.equal(readCompletionClause(player,r.nativeContractYear,{...pin,version:pin.version+1}),undefined)
  }
})

test('external clauses never claim documentary Real provenance', () => {
  for(const r of scope.gameClauseReferences.filter(r=>r.sourceContext==='REAL')){assert.equal(r.sourceContext,'REAL');assert.equal(r.verifiedRealContract,false)}
  assert(scope.gameClauseReferences.every(r=>Number(r.amount)>0))
})
