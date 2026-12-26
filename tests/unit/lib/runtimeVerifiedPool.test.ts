import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {PoolClient} from 'pg'
import {idleVerifiedConnector,runtimeVerifiedPool} from '../../../lib/runtimeVerifiedPool'
type Probe={text:string;query_timeout?:number}
type FakeClient={id:number;dead?:boolean;on:()=>void;removeListener:()=>void;query:(q:string|Probe)=>Promise<{rows:unknown[]}>;release:(destroy?:Error|boolean)=>void}
function fixture(failures:string[]=[]){
 let now=0,connects=0,replacements=0,sequence=0
 const releases:{id:number;destroy:boolean}[]=[],queries:{id:number;text:string;timeout?:number}[]=[]
 let live:FakeClient|undefined
 const connect=async()=>{
  connects++
  if(!live||live.dead){const id=++sequence;live={id,on:()=>{},removeListener:()=>{},release:()=>{},query:async(q:string|Probe)=>{
    queries.push({id,text:typeof q==='string'?q:q.text,timeout:typeof q==='string'?undefined:q.query_timeout})
    if(typeof q!=='string'&&q.text==='SELECT 1'&&failures.length)throw Object.assign(Error('transport fault'),{code:failures.shift()})
    return{rows:[]}
  }}}
  const borrowed=live
  borrowed.release=(destroy?:Error|boolean)=>{releases.push({id:borrowed.id,destroy:!!destroy});if(destroy)borrowed.dead=true}
  return borrowed as unknown as PoolClient
 }
 return{take:idleVerifiedConnector(connect,()=>now,()=>{replacements++}),advance:(n:number)=>{now+=n},queries,releases,counts:()=>({connects,replacements})}
}
test('fresh and active transports incur no probe; idle reuse is verified before caller SQL',async()=>{
 const f=fixture();(await f.take()).release();f.advance(50);(await f.take()).release();assert.equal(f.queries.length,0)
 f.advance(1000);const client=await f.take();await client.query('SELECT application_read');client.release()
 assert.deepEqual(f.queries.map(q=>q.text),['SELECT 1','SELECT application_read']);assert.equal(f.queries[0].timeout,undefined,'Probe must use the total acquisition deadline, not an independent short query timer')
 assert.deepEqual(f.counts(),{connects:3,replacements:0});assert.equal(f.releases.length,3)
})
test('a dead idle socket is destroyed and replaced before application SQL runs exactly once',async()=>{
 const f=fixture(['ECONNRESET']);(await f.take()).release();f.advance(1000)
 const client=await f.take();await client.query('SELECT application_read');client.release()
 assert.deepEqual(f.queries.map(q=>q.text),['SELECT 1','SELECT 1','SELECT application_read'])
 assert(f.releases.some(r=>r.id===1&&r.destroy));assert.deepEqual(f.counts(),{connects:3,replacements:1})
})
test('permission failures are not retried and no application statement is attempted',async()=>{
 const f=fixture(['42501']);(await f.take()).release();f.advance(1000)
 await assert.rejects(f.take,(error:unknown)=>(error as {code?:string}).code==='42501');assert.equal(f.counts().connects,2)
 assert.deepEqual(f.queries.map(q=>q.text),['SELECT 1']);assert.equal(f.releases.at(-1)?.destroy,true)
})
test('transport recovery is bounded and cleans up both failed clients',async()=>{
 const f=fixture(['ECONNRESET','ECONNRESET']);(await f.take()).release();f.advance(1000)
 await assert.rejects(f.take,(error:unknown)=>(error as {code?:string}).code==='ECONNRESET');assert.equal(f.counts().connects,3)
 assert.equal(f.releases.filter(r=>r.destroy).length,2);assert.equal(f.queries.length,2)
})
test('public runtime bounds connections per function to two without changing acquisition=8000 or Preview destinations',async()=>{
 assert.equal(runtimeVerifiedPool('postgresql://example@127.0.0.1/db',{VERCEL_ENV:'production'}),undefined)
 assert.equal(runtimeVerifiedPool('postgresql://example@pooled.db.prisma.io/db',{VERCEL_ENV:'preview'}),undefined)
 const pool=runtimeVerifiedPool('postgresql://example@pooled.db.prisma.io/db',{VERCEL_ENV:'production'})!
 const options=(pool as unknown as {options:{max:number;connectionTimeoutMillis:number}}).options
 assert.equal(options.max,2);assert.equal(options.connectionTimeoutMillis,8000);await pool.end()
})

test('the same connector can be exercised only on the explicitly isolated loopback fixture',async()=>{
 const url='postgresql://perf@127.0.0.1:55438/perf_catalog_utf8'
 assert.equal(runtimeVerifiedPool(url,{}),undefined)
 assert.equal(runtimeVerifiedPool(url,{VERCEL_ENV:'production',FUTSCOUT_PERF_LOCAL:'1'}),undefined)
 assert.equal(runtimeVerifiedPool(url.replace('55438','5432'),{FUTSCOUT_PERF_LOCAL:'1'}),undefined)
 const pool=runtimeVerifiedPool(url,{FUTSCOUT_PERF_LOCAL:'1'})!;assert(pool);await pool.end()
})

test('an idle client acquired after the remaining verification budget is destroyed rather than leaked',async()=>{
 let now=0,calls=0,destroyed=0
 const client={query:async()=>({rows:[]}),release:(destroy?:boolean)=>{if(destroy)destroyed++}} as unknown as PoolClient
 const take=idleVerifiedConnector(async()=>{if(++calls>1)await new Promise(r=>setTimeout(r,20));return client},()=>now,()=>{},5)
 ;(await take()).release();now=1000
 await assert.rejects(take,{code:'ETIMEDOUT'});assert.equal(destroyed,1)
})
