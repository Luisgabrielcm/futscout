import test from 'node:test'
import assert from 'node:assert/strict'
import scope from '../lib/economicData/ownerEconomicCompletionScope.json'
import { hasCompletionClause, readCompletionClause } from '../lib/economicData/ownerEconomicCompletion'
import { careerEconomicCells } from '../lib/fc27Economics'

test('C references are scoped to seven Game and two Real missing fields only',()=>{
 const game=scope.gameClauseReferences.filter(r=>r.sourceContext==='GAME')
 assert.deepEqual(game.map(r=>r.eaId).sort(),['82948','85894','229391','259913','279144','85435','89824'].sort())
 assert.deepEqual(scope.realClauseReferences.map(r=>r.eaId).sort(),['82948','229391'].sort())
 assert.equal(scope.gameClauseReferences.filter(r=>r.sourceContext==='REAL').length,49)
 for(const context of ['GAME','REAL']as const)for(const r of context==='GAME'?game:scope.realClauseReferences){
  const p={id:r.playerId,externalId:r.eaId,dateOfBirth:new Date(r.birthDate),clubId:r.legacyClubId},pin=r.clubSelection??undefined
  assert(hasCompletionClause(r.playerId,context));const v=readCompletionClause(p,r.nativeContractYear,pin,context)
  assert.equal(v?.amount,Number(r.amount));assert.equal(v?.currency,'EUR');assert.equal(v?.reference.sourceContext,'GAME')
  assert.equal(v?.reference.nativeSaveSHA256,'877e15c8cc9a98bb1f9c34357940b8e3f4a28312cf97ade1d82aed8591987ea7')
  assert.equal(v?.reference.verifiedRealContract,false)
  assert.equal(readCompletionClause({...p,externalId:'999'},r.nativeContractYear,pin,context),undefined)
  assert.equal(readCompletionClause({...p,dateOfBirth:new Date('1900-01-01')},r.nativeContractYear,pin,context),undefined)
  assert.equal(readCompletionClause(p,r.nativeContractYear+1,pin,context),undefined)
  if(pin)assert.equal(readCompletionClause(p,r.nativeContractYear,{...pin,version:pin.version+1},context),undefined)
  for(const locale of ['pt','en']as const){const cells=careerEconomicCells({source:'EA SPORTS FC 27',salary:null,contractYear:r.nativeContractYear,clause:v!},locale,context);assert(cells.clause?.value);assert(cells.clause?.source.includes('FC 27'));if(context==='REAL')assert(cells.clause?.source.includes(locale==='pt'?'não é contrato real confirmado':'not a verified real contract'))}
 }
})
test('single-context and retained players never gain a Real clause accidentally',()=>{
 for(const r of scope.gameClauseReferences.filter(r=>r.sourceContext==='GAME'&&!scope.realClauseReferences.some(x=>x.eaId===r.eaId))){assert.equal(hasCompletionClause(r.playerId,'REAL'),false)}
 for(const ea of ['276198'])assert(!scope.gameClauseReferences.some(r=>r.eaId===ea))
 for(const r of [...scope.realClauseReferences,...scope.gameClauseReferences.filter(r=>r.sourceContext==='GAME')]){assert.equal(r.squadVersion,null);assert.equal(r.sourceField,'players.releaseclause/pSzm')}
})
