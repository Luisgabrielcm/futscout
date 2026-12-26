import {test} from 'node:test'
import assert from 'node:assert/strict'
import {futureReadQueue,keyedFutureReadQueue} from '../../../lib/publicReadRevisionQueue'

test('simultaneous revision checks share a future query, never a completed value',async()=>{
  let calls=0
  const read=futureReadQueue(async()=>++calls)
  assert.deepEqual(await Promise.all(Array.from({length:100},()=>read())),Array(100).fill(1))
  assert.equal(await read(),2);assert.equal(calls,2)
})

test('a caller arriving after dispatch cannot inherit a snapshot preceding its call',async()=>{
  let version=1,calls=0,release!:()=>void,started!:()=>void
  const dispatched=new Promise<void>(resolve=>{started=resolve})
  const read=futureReadQueue(async()=>{
    calls++;const observed=version
    if(calls===1){started();await new Promise<void>(resolve=>{release=resolve})}
    return observed
  })
  const before=read();await dispatched;version=2
  const after=read(),alsoAfter=read()
  assert.equal(calls,1,'No competing metadata query while the preceding one is active')
  release();assert.equal(await before,1)
  assert.deepEqual(await Promise.all([after,alsoAfter]),[2,2]);assert.equal(calls,2)
})

test('failures reject the affected burst and cannot poison a subsequent check',async()=>{
  let calls=0
  const read=futureReadQueue(async()=>{if(++calls===1)throw Error('temporary');return 2})
  const results=await Promise.allSettled([read(),read()])
  assert(results.every(r=>r.status==='rejected'))
  assert.equal(await read(),2);assert.equal(calls,2)
})

test('identity-specific bursts share only a future query and never a completed or preceding snapshot',async()=>{
 const read=keyedFutureReadQueue<number>();let calls=0,version=1,release!:()=>void,started!:()=>void
 const dispatched=new Promise<void>(r=>{started=r})
 const query=async()=>{calls++;const value=version;if(calls===1){started();await new Promise<void>(r=>{release=r})};return value}
 const first=read('build:player-a',query),same=read('build:player-a',query);await dispatched
 version=2;const later=read('build:player-a',query);release()
 assert.deepEqual(await Promise.all([first,same,later]),[1,1,2]);assert.equal(calls,2)
 assert.equal(await read('build:player-a',query),2);assert.equal(calls,3)
})

test('distinct identity budgets bypass coalescing safely and release idle entries',async()=>{
 const read=keyedFutureReadQueue<number>(1);let release!:()=>void,started!:()=>void,calls=0
 const dispatched=new Promise<void>(r=>{started=r})
 const a=read('a',async()=>{started();await new Promise<void>(r=>{release=r});return 1});await dispatched
 const b=await read('b',async()=>++calls);assert.equal(b,1)
 release();await a
 const query=async()=>++calls
 assert.deepEqual(await Promise.all([read('b',query),read('b',query)]),[2,2]);assert.equal(calls,2)
})
