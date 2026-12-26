import {test} from 'node:test'
import assert from 'node:assert/strict'
import {futureReadQueue} from '../../../lib/publicReadRevisionQueue'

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
