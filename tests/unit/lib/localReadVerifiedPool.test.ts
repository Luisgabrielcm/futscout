import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {PoolClient} from 'pg'
import {EventEmitter} from 'node:events'
import {acquireVerifiedReadClient,localReadVerifiedPool} from '../../../lib/localReadVerifiedPool'

test('a dead idle client is destroyed and replaced before any business SQL or BEGIN',async()=>{
 const events:string[]=[],stale={query:async()=>{events.push('stale.SELECT1');throw Error('Connection terminated unexpectedly')},release:(destroy:boolean)=>events.push('stale.destroy='+destroy)} as unknown as PoolClient
 const healthy={query:async(q:{text:string;query_timeout:number})=>{assert.deepEqual(q,{text:'SELECT 1',query_timeout:750});events.push('healthy.SELECT1')},release:()=>events.push('healthy.release')} as unknown as PoolClient
 let calls=0;assert.equal(await acquireVerifiedReadClient(async()=>++calls===1?stale:healthy),healthy)
 assert.equal(calls,2);assert.deepEqual(events,['stale.SELECT1','stale.destroy=true','healthy.SELECT1'])
})
test('only two failed acquisitions are attempted and both clients are released',async()=>{
 let connects=0,destroys=0
 await assert.rejects(acquireVerifiedReadClient(async()=>{connects++;return {query:async()=>{throw Object.assign(Error('transport unavailable'),{code:'ECONNRESET'})},release:(destroy:boolean)=>{assert.equal(destroy,true);destroys++}} as unknown as PoolClient}),/transport unavailable/)
 assert.equal(connects,2);assert.equal(destroys,2)
})
test('authentication and programming failures are propagated without a retry',async()=>{
 let calls=0;await assert.rejects(acquireVerifiedReadClient(async()=>{calls++;throw Object.assign(Error('authentication failed'),{code:'28P01'})}),/authentication failed/);assert.equal(calls,1)
})
test('a socket error during the probe is handled and the temporary listener is removed',async()=>{
 const socket=new EventEmitter(),error=Object.assign(Error('Connection terminated unexpectedly'),{code:'ECONNRESET'});let destroyed=false,calls=0
 const bad=Object.assign(socket,{query:async()=>{socket.emit('error',error);throw error},release:(destroy:boolean)=>{destroyed=destroy}}) as unknown as PoolClient
 const good={query:async()=>({rows:[]}),release:()=>{}} as unknown as PoolClient
 assert.equal(await acquireVerifiedReadClient(async()=>++calls===1?bad:good),good);assert.equal(destroyed,true);assert.equal(socket.listenerCount('error'),0)
})
test('a healthy client stays owned by the caller and Production creates no alternate pool',async()=>{
 let releases=0;const client={query:async()=>({rows:[{one:1}]}),release:()=>{releases++}} as unknown as PoolClient
 assert.equal(await acquireVerifiedReadClient(async()=>client),client);assert.equal(releases,0)
 assert.equal(localReadVerifiedPool('postgresql://unused.invalid/db',{VERCEL_ENV:'production',CLUB_CONTEXTS_PREVIEW_READ_ONLY:'1',FUTSCOUT_LOCAL_PROFILE_REVIEW:'1'}),undefined)
})
