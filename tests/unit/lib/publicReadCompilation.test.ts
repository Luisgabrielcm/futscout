import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePublicCompilationTasks, publicCompilationRootKinds, publicDirectorySections,preparedCompilation,preparedCompilationRootsValid } from '../../../lib/publicReadCompilation'
import * as compilation from '../../../lib/publicReadCompilation'
import * as records from '../../../lib/publicReadProjection'
import * as codec from '../../../lib/publicReadCodec'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

test('compiler accepts only bounded fixed public readers and rejects executable or extra fields', () => {
  const valid = [{kind:'player',slug:'player-1'},{kind:'club',slug:'club-1',context:'GAME'},{kind:'league',slug:'league-1',context:'REAL'},{kind:'directory',locale:'en',context:'REAL'}]
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify(valid.slice(0,3))),valid.slice(0,3))
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([valid[3]])),[valid[3]])
  const membership={kind:'membership',slug:'membership-002000'}
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([membership])),[membership])
  for (const invalid of [[], [valid[0],valid[0]], [...valid,valid[0]], null, [{kind:'sql',sql:'SELECT 1'}], [{kind:'player',slug:'x',sql:'SELECT 1'}],
    [{kind:'player',slug:'../../private'}], [{kind:'club',slug:'x',context:'ADMIN'}], [{kind:'directory',locale:'fr',context:'GAME'}],valid,
    [membership,valid[0]],[{kind:'membership',slug:'membership-000001'}],[{kind:'membership',slug:'../../private'}]])
    assert.throws(()=>parsePublicCompilationTasks(JSON.stringify(invalid)),/PUBLIC_COMPILE/)
})

function preparedFixture(){
 const now=new Date(),tasks=parsePublicCompilationTasks(JSON.stringify([{kind:'directory',context:'GAME',locale:'pt',section:'featured'}]))
 const rows=['players:featured','home:discovery'].map((kind,i)=>({revision:'c'.repeat(64),kind,input:String(i+1).repeat(64),...records.publicReadRecord({id:'native-'+i},now)}))
 const value={schema:1 as const,tasks,manifest:'a'.repeat(64),records:2,skipped:[],roots:rows.map(({revision,kind,input,digest,validUntil})=>({revision,kind,input,digest,validUntil}))}
 value.manifest=records.publicReadHash(JSON.stringify(['c'.repeat(64),tasks,value.roots.map(r=>records.publicReadHash(JSON.stringify([r.revision,r.kind,r.input,r.digest,r.validUntil]))).sort()]))
 return{now,tasks,rows,value}
}
test('prepared compilation requires complete roots, matching tasks, current validity and intact bytes',()=>{
 const {now,tasks,rows,value}=preparedFixture(),receipt=preparedCompilation(value,tasks,now)
 assert(receipt);assert(preparedCompilationRootsValid(receipt,rows,now,records.publicReadHash))
 assert.equal(preparedCompilation({manifest:value.manifest},tasks,now),null)
 assert.equal(preparedCompilation({...value,roots:value.roots.slice(0,1)},tasks,now),null)
 assert.equal(preparedCompilation(value,[{kind:'directory',context:'REAL',locale:'pt',section:'featured'}],now),null)
 assert.equal(preparedCompilation(value,tasks,new Date(Date.parse(rows[0].validUntil)+1)),null)
 for(const bad of [rows.slice(1),[rows[0],rows[0]],rows.map((r,i)=>i?{...r,payload:r.payload+' '} :r),rows.map((r,i)=>i?{...r,digest:'b'.repeat(64)}:r)])
   assert.equal(preparedCompilationRootsValid(receipt,bad,now,records.publicReadHash),false)
})
test('real compiler reuses verified prepared roots without executing readers and rejects a concurrent revision change',async()=>{
 const {tasks,rows,value}=preparedFixture(),revision='c'.repeat(64)
 let marker=records.publicReadRecord(value,new Date())
 let queries=0,moved=false,moveOnRoots=false
 const mocks:Record<string,unknown>={'server-only':{},'../lib/prisma':{prisma:{}},'../lib/publicReadProjection':records,'../lib/publicReadCodec':codec,'../lib/publicReadCompilation':compilation,
  './publicReadProjection.server':{currentPublicReadRevision:async()=>({token:moved?'d'.repeat(64):revision}),collectPublicReadProjections:async()=>{throw Error('PREPARED_READERS_MUST_NOT_RUN')}},
  '../lib/publicReadRetention':{pruneExpiredPublicReadProjections:async()=>{}},'../lib/publicReadPersistence':{persistPublicReadBatch:async()=>{throw Error('PREPARED_ROWS_MUST_NOT_BE_REWRITTEN')}}}
 for(const name of ['playerService','homeDiscovery.server','playerRealLifeService','clubService','leagueService','countryService','adminEconomic.server','researchEconomicRead.server','fc27EconomicRead.server','realStatisticsRead.server','publicMembershipDirectory.server'])mocks['./'+name]={}
 const service=loadCatalogModule<typeof import('../../../services/publicReadCompilation.server')>('services/publicReadCompilation.server.ts',mocks)
 const db={query:async(sql:string)=>{assert.doesNotMatch(sql,/\b(?:INSERT|UPDATE|DELETE|DROP)\b/);queries++;if(queries===2&&moveOnRoots)moved=true;return{rows:queries===1?[marker]:rows}}}
 const connection=db as unknown as Parameters<typeof service.compilePublicReads>[0]
 // The server module runs in a separate VM; compare the JSON response contract.
 assert.deepEqual(JSON.parse(JSON.stringify(await service.compilePublicReads(connection,revision,JSON.stringify(tasks)))),{revision,tasks:1,records:2,skipped:[],manifest:value.manifest})
 assert.equal(queries,2)
 queries=0;moveOnRoots=true
 await assert.rejects(service.compilePublicReads(connection,revision,JSON.stringify(tasks)),/PUBLIC_COMPILE_REVISION_CHANGED/)
 queries=0;moved=false;moveOnRoots=false;marker=records.publicReadRecord({...value,manifest:'e'.repeat(64)},new Date())
 await assert.rejects(service.compilePublicReads(connection,revision,JSON.stringify(tasks)),/PUBLIC_COMPILE_RECEIPT_INTEGRITY/)
 assert.equal(queries,1)
})

test('bounded directory sections preserve complete root coverage and reject arbitrary readers',()=>{
  for(const context of ['GAME','REAL'] as const){
    const tasks=publicDirectorySections.map(section=>({kind:'directory' as const,context,locale:'en' as const,section}))
    for(const task of tasks)assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([task])),[task])
    assert.deepEqual([...publicCompilationRootKinds(tasks)].sort(),[...publicCompilationRootKinds([{kind:'directory',context,locale:'en'}])].sort())
  }
  for(const section of ['sql','../../private','',null])assert.throws(()=>parsePublicCompilationTasks(JSON.stringify([{kind:'directory',context:'GAME',locale:'en',section}])),/PUBLIC_COMPILE/)
})

test('country preparation requires the context-versioned nationality root, never the legacy aggregate',()=>{
  for(const context of ['GAME','REAL'] as const)assert.deepEqual(
    [...publicCompilationRootKinds([{kind:'directory',context,locale:'en',section:'countries'}])],['countries:list:v3'])
})

test('evidence-bound v3 preparation cannot reuse a v2 nationality receipt',()=>{
 const tasks=parsePublicCompilationTasks(JSON.stringify([{kind:'directory',context:'GAME',locale:'pt',section:'countries'}]))
 const now=new Date('2026-12-31T00:00:00Z'),receipt={schema:1,tasks,manifest:'f'.repeat(64),records:1,skipped:[],roots:[{revision:'a'.repeat(64),kind:'countries:list:v3',input:records.publicReadHash(codec.encodePublicRead(['GAME','b'.repeat(64)])),digest:'c'.repeat(64),validUntil:'2027-01-01T00:00:00Z'}]}
 assert(preparedCompilation(receipt,tasks,now))
 const stale=structuredClone(receipt);stale.roots[0].kind='countries:list:v2';assert.equal(preparedCompilation(stale,tasks,now),null)
})

test('the real compiler prepares both nationality contexts for a single deduplicated country task',async()=>{
 const revision='c'.repeat(64),contexts:string[]=[],persisted:unknown[]=[]
 // The loader has its own Object/Date realm; normalize only this mock bridge.
 const bridge={...records,publicReadRecord:(value:unknown,now:Date,until?:Date)=>records.publicReadRecord(JSON.parse(JSON.stringify(value)),new Date(now),until?new Date(until):undefined)}
 const mocks:Record<string,unknown>={'server-only':{},'../lib/prisma':{prisma:{}},'../lib/publicReadProjection':bridge,'../lib/publicReadCodec':codec,'../lib/publicReadCompilation':compilation,
  './publicReadProjection.server':{currentPublicReadRevision:async()=>({token:revision}),collectPublicReadProjections:async(run:()=>Promise<void>)=>{
    await run();return{revision:{token:revision},skipped:[],records:contexts.map(context=>({revision,kind:'countries:list:v3',input:records.publicReadHash(codec.encodePublicRead([context])),record:records.publicReadRecord([{slug:'no',total:context==='GAME'?510:385}],new Date())}))}
  }},'./countryService':{getCountries:async(context:string)=>{contexts.push(context)}},
  '../lib/publicReadRetention':{pruneExpiredPublicReadProjections:async()=>{}},'../lib/publicReadPersistence':{persistPublicReadBatch:async(_db:unknown,rows:unknown[])=>{persisted.push(...rows)}}}
 for(const name of ['playerService','homeDiscovery.server','searchEntities.server','playerRealLifeService','clubService','leagueService','adminEconomic.server','researchEconomicRead.server','fc27EconomicRead.server','realStatisticsRead.server','publicMembershipDirectory.server'])mocks['./'+name]={}
 const service=loadCatalogModule<typeof import('../../../services/publicReadCompilation.server')>('services/publicReadCompilation.server.ts',mocks)
 const connection={query:async()=>({rows:[]})} as unknown as Parameters<typeof service.compilePublicReads>[0]
 const result=await service.compilePublicReads(connection,revision,JSON.stringify([{kind:'directory',context:'GAME',locale:'pt',section:'countries'}]))
 assert.deepEqual(contexts,['GAME','REAL']);assert.equal(result.records,2);assert.equal(persisted.length,2);assert.match(result.manifest,/^[a-f0-9]{64}$/)
})

