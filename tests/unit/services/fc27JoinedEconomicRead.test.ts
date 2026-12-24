import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {prepareFC27Writes} from '../../../services/fc27EconomicPreparation'
import * as economics from '../../../lib/fc27Economics'
import * as readonly from '../../../lib/prismaReadOnly'
import * as birthPolicy from '../../../lib/fc27BirthReferencePolicy'
import * as identityPolicy from '../../../lib/fc27EaIdentityPolicy'

for(const context of ['GAME','REAL'] as const)test(`joined ${context} economics preserves verified read-only rollback and projection after release`,async()=>{
 const gate={...economics.fc27ReleaseGate(true),artifactHash:'a'.repeat(64)},birth='2000-01-02'
 const local={id:'joined-player',externalId:'990001',birthDate:birth,hasRealIdentity:true}
 const writes=prepareFC27Writes([{eaId:990001,birthDate:birth,wageOriginalRaw:100,contractValidUntilRaw:2030,releaseClauseRaw:0,fictionalEvidence:null}],[local],gate,'2026-12-03T14:00:00Z').writes
 let active=false,reads=0,rolledBack=0
 const states=writes.map(w=>({...w.state,amount:w.state.amount===null?null:{toString:()=>{assert(!active);return String(w.state.amount)},greaterThan:(n:number)=>Number(w.state.amount)>n},contractUntil:w.state.contractUntil?new Date(w.state.contractUntil):null}))
 const root={}
 const joined={$transaction:async(run:(tx:unknown)=>Promise<unknown>,options:unknown)=>{
  assert.deepEqual(options,readonly.READ_ONLY_SNAPSHOT_OPTIONS);active=true;let readOnly=false
  const tx={$executeRawUnsafe:async(sql:string)=>{assert.equal(sql,'SET TRANSACTION READ ONLY');readOnly=true},$queryRawUnsafe:async(sql:string)=>{assert.equal(sql,'SHOW transaction_read_only');return[{transaction_read_only:'on'}]},player:{findMany:async(args:{relationLoadStrategy:string;select:{economicStates:{where:unknown}}})=>{
   assert(active&&readOnly);reads++;assert.equal(args.relationLoadStrategy,'join')
   assert.deepEqual(JSON.parse(JSON.stringify(args.select.economicStates.where)),{provider:'FC27_CAREER',context:'EA_CAREER',snapshotVersion:'economico-a-v1'})
   return[{id:local.id,externalId:local.externalId,dateOfBirth:new Date(birth),clubId:null,economicStates:states,clubContextSelection:null}]
  }}}
  try{await run(tx);throw Error('ROLLBACK_REQUIRED')}catch(e){assert.equal((e as Error).message,'READ_ONLY_FINISHED');rolledBack++;throw e}finally{active=false}
 }}
 const service=loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts',{
  'server-only':{},'../lib/fc27Economics':{...economics,FC27_POLICY:gate},'../lib/prismaReadOnly':readonly,
  '../lib/fc27BirthReferencePolicy':birthPolicy,'../lib/fc27EaIdentityPolicy':identityPolicy,
  '../lib/publicReadClientIdentity':{isPublicReadClient:(db:unknown)=>db===root},'./relationalRead.server':{relationalReadClient:async()=>joined},
 })
 const value=await service.readPublishedFC27EconomicBatch(root as Parameters<typeof service.readPublishedFC27EconomicBatch>[0],[local.id],context)
 assert.equal(value.get(local.id)?.salary?.amount,100);assert.equal(value.get(local.id)?.contractYear,2030);assert.equal(value.get(local.id)?.clause.status,'UNKNOWN');assert.equal(reads,1);assert.equal(rolledBack,1)
})
