import test from 'node:test'
import assert from 'node:assert/strict'
import { readEconomicMarketValue } from '../../../lib/economicData/read'
import { externalReferenceScope, approvedExternalReference, EXTERNAL_REFERENCE_POLICY, EXTERNAL_REFERENCE_PROVIDER } from '../../../lib/economicData/externalReference'
import { createPlayerEconomicWriter } from '../../../services/playerEconomicPersistence'
import { economicFingerprint, type EconomicStateInput } from '../../../lib/economicData/value'

const first=externalReferenceScope[0]
function player(r=first){return{id:r.playerId,externalId:r.eaId,economicCurrents:[{policyVersion:EXTERNAL_REFERENCE_POLICY,observation:{observedAt:new Date('2026-12-08T00:00:00Z'),state:{field:'MARKET_VALUE',context:'REAL_WORLD',provider:EXTERNAL_REFERENCE_PROVIDER,presence:'VALUE',amount:{toString:()=>r.amount},currency:'EUR',confidence:'HIGH',matchState:'MATCHED',status:'VALID',contentHash:r.contentHash}}}]}}
test('all 75 exact bindings read in shared Game and Real source-currency paths',()=>{
 assert.equal(externalReferenceScope.length,75)
 assert.equal(new Set(externalReferenceScope.map(r=>r.eaId)).size,75)
 for(const r of externalReferenceScope)for(const path of ['EUR_ONLY','SOURCE'] as const){
  const result=readEconomicMarketValue(player(r) as never,path)
  assert.equal(result.marketValue,Number(r.amount));assert.equal(result.marketValueReadState,'READY')
  assert.equal(result.economicMarketValue?.provider,EXTERNAL_REFERENCE_PROVIDER)
  assert.equal(result.economicMarketValue?.noticeRequired,true)
 }
 assert(!externalReferenceScope.some(r=>['191856','238263'].includes(r.eaId)))
})
test('wrong identity, content hash, policy, amount and currency cannot display',()=>{
 for(const modify of [(p:ReturnType<typeof player>)=>{p.id='other'},(p:ReturnType<typeof player>)=>{p.externalId='191856'},(p:ReturnType<typeof player>)=>{p.economicCurrents[0].policyVersion='other'},(p:ReturnType<typeof player>)=>{p.economicCurrents[0].observation.state.contentHash='0'.repeat(64)},(p:ReturnType<typeof player>)=>{p.economicCurrents[0].observation.state.amount={toString:()=>'1.00'}},(p:ReturnType<typeof player>)=>{p.economicCurrents[0].observation.state.currency='USD'}]){
  const p=player();modify(p);assert.equal(readEconomicMarketValue(p as never,'SOURCE').marketValue,null)
 }
 assert.equal(approvedExternalReference('other',first.eaId,first.contentHash,EXTERNAL_REFERENCE_POLICY),null)
})
function state():EconomicStateInput{return{playerId:first.playerId,provider:EXTERNAL_REFERENCE_PROVIDER,providerPlayerId:first.sourceUrl.split('/').at(-1)!,field:'MARKET_VALUE',context:'REAL_WORLD',snapshotVersion:'owner-tm-2026-11-v1',presence:'VALUE',amount:first.amount,currency:'EUR',period:null,contractUntil:null,datePrecision:null,providerEffectiveAt:first.claimedEffectiveAt,confidence:'HIGH',matchState:'MATCHED',status:'VALID',metadata:{source:'OWNER_SUPPLIED_TRANSFERMARKT_REFERENCE_UNVERIFIED_ORIGIN',sourceVersion:'nov2026-user-file',evidenceRef:'owner/external-75/70d3200db0b1a05d806ceeb052ff97e53c29a307dcf8b137f14199dcb7635034'}}}
function harness(existing=false,failReadBack=false){
 const saved:unknown[]=[]
 const db={$transaction:async(work:(tx:unknown)=>Promise<unknown>)=>{
  const pending:unknown[]=[];let current:unknown=existing?{revision:2,observationId:'existing'}:null
  const tx={$queryRaw:async()=>[{admitted:true}],player:{findUnique:async()=>({externalId:first.eaId,dateOfBirth:new Date(first.birthDate)})},playerEconomicState:{findUnique:async()=>null,create:async({data}:{data:unknown})=>{pending.push(data);return{id:'state',...(data as object)}}},playerEconomicObservation:{create:async()=>{pending.push('observation');return{id:'observation'}}},playerEconomicCurrent:{findUnique:async()=>current,create:async({data}:{data:unknown})=>{current=failReadBack?{observationId:'wrong'}:data;pending.push(current);return current}}}
  const result=await work(tx);saved.push(...pending);return result
 }}
 const command={state:state(),observedAt:'2026-12-08T00:00:00.000Z',requestId:'test-reference',selectCurrent:true,expectedRevision:null,selectionReason:'OWNER_REFERENCE',policyVersion:EXTERNAL_REFERENCE_POLICY,expectedEaId:first.eaId,expectedBirthDate:first.birthDate}
 const writer=createPlayerEconomicWriter(db as never,[{provider:EXTERNAL_REFERENCE_PROVIDER,context:'REAL_WORLD',field:'MARKET_VALUE',evidenceRef:'owner/test'}])
 return{writer,command,saved}
}
test('transaction writer commits exact scope and never overwrites an existing Current',async()=>{
 assert.equal(economicFingerprint(state()),first.contentHash)
 const ok=harness();await ok.writer(ok.command);assert.equal(ok.saved.length,3)
 const conflict=harness(true);await assert.rejects(conflict.writer(conflict.command),/ECONOMIC_CAS_CONFLICT/);assert.equal(conflict.saved.length,0)
})
test('late confirmation failure rolls back the whole transaction',async()=>{
 const h=harness(false,true);await assert.rejects(h.writer(h.command),/ECONOMIC_READ_BACK_CONFLICT/);assert.equal(h.saved.length,0)
})
test('writer rejects altered source state and overwrite revision before transaction',async()=>{
 const h=harness();await assert.rejects(h.writer({...h.command,expectedRevision:1}),/EXTERNAL_REFERENCE_SCOPE/)
 await assert.rejects(h.writer({...h.command,state:{...h.command.state,amount:'1.00'}}),/EXTERNAL_REFERENCE_SCOPE/)
 assert.equal(h.saved.length,0)
})
