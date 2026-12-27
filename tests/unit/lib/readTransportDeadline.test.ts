import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {PoolClient} from 'pg'
import {beforeTransportDeadline} from '../../../lib/readTransportDeadline'
import {acquireVerifiedReadClient} from '../../../lib/localReadVerifiedPool'

test('queued socket completion wins over a timer delayed by the event loop',async()=>{
  let timer!:()=>void,check!:()=>void,resolveIO!:(value:string)=>void
  const io=new Promise<string>(resolve=>{resolveIO=resolve})
  const result=beforeTransportDeadline(io,performance.now()+750,undefined,{later:f=>{timer=f;return 1},afterIO:f=>{check=f;return 2},cancelLater:()=>{},cancelAfterIO:()=>{}})
  timer();resolveIO('healthy');await Promise.resolve();check();assert.equal(await result,'healthy')
})

test('an early timer wake-up rechecks the monotonic deadline instead of rejecting healthy pending I/O',async()=>{
  const wakeups:Array<()=>void>=[],checks:Array<()=>void>=[],delays:number[]=[],cancelled:number[]=[]
  let resolveIO!:(value:string)=>void,settled=false
  const pending=new Promise<string>(resolve=>{resolveIO=resolve})
  const result=beforeTransportDeadline(pending,performance.now()+60000,undefined,{
    later:(callback,ms)=>{wakeups.push(callback);delays.push(ms);return wakeups.length},
    afterIO:callback=>{checks.push(callback);return checks.length},
    cancelLater:handle=>{cancelled.push(Number(handle))},cancelAfterIO:()=>{},
  })
  void result.then(()=>{settled=true},()=>{settled=true})
  wakeups[0]();checks[0]();await Promise.resolve()
  assert.equal(settled,false)
  assert.equal(wakeups.length,2)
  assert(delays.every(ms=>Number.isInteger(ms)&&ms>0))
  resolveIO('healthy');assert.equal(await result,'healthy')
  assert.deepEqual(cancelled,[2])
})
test('unresponsive verification is bounded across retries and destroys the owned client',async(t)=>{
  let connects=0,destroys=0,now=0,started!:()=>void
  const probing=new Promise<void>(resolve=>{started=resolve})
  t.mock.method(performance,'now',()=>now)
  t.mock.timers.enable({apis:['setTimeout','setImmediate']})
  const pending=assert.rejects(acquireVerifiedReadClient(async()=>{connects++;return {query:()=>{started();return new Promise(()=>{})},release:(destroy:boolean)=>{if(destroy)destroys++}} as unknown as PoolClient},25),{code:'ETIMEDOUT'})
  await probing
  // Expire the shared budget exactly. Native millisecond rounding can fire an
  // OS timer slightly early and leave enough time for the permitted retry.
  now=25
  t.mock.timers.tick(25)
  t.mock.timers.runAll()
  await pending
  assert.equal(connects,1);assert.equal(destroys,1)
})
test('a connection arriving after its acquisition deadline is destroyed and never used',async()=>{
  let release!:()=>void,queries=0,destroys=0
  const pending=new Promise<PoolClient>(resolve=>{release=()=>resolve({query:async()=>{queries++},release:(destroy:boolean)=>{if(destroy)destroys++}} as unknown as PoolClient)})
  await assert.rejects(acquireVerifiedReadClient(()=>pending,10),{code:'ETIMEDOUT'})
  release();await Promise.resolve();await Promise.resolve();assert.equal(queries,0);assert.equal(destroys,1)
})

test('a rejected transport is never interpreted as healthy even with an empty rejection reason',async()=>{
  await beforeTransportDeadline(Promise.reject(null),performance.now()+100).then(()=>assert.fail('must reject'),reason=>assert.equal(reason,null))
})
