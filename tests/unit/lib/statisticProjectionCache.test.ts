import assert from 'node:assert/strict'
import {test} from 'node:test'
import {statisticProjectionCache} from '../../../lib/statisticProjectionCache'

test('content projections reuse canonical inputs and protect shared results from mutation',()=>{
  const read=statisticProjectionCache<{values:number[]}>();let calls=0
  const project=()=>{calls++;return{values:[0,2]}}
  const first=read({id:'a',source:{goals:0,assists:null}},project)
  assert.equal(read({source:{assists:null,goals:0},id:'a'},project),first)
  assert.equal(calls,1);assert(Object.isFrozen(first.values))
  assert.throws(()=>first.values.push(3));assert.deepEqual(first.values,[0,2])
})
test('edits, identity changes, deletion and rollback are selected by content rather than TTL',()=>{
  const read=statisticProjectionCache<number[]>();let calls=0
  const get=(id:string,goals:number|null)=>read({id,goals},()=>{calls++;return goals===null?[]:[goals]})
  const old=get('a',0);assert.deepEqual(get('a',1),[1]);assert.deepEqual(get('b',0),[0]);assert.deepEqual(get('a',null),[])
  assert.equal(get('a',0),old);assert.equal(calls,4)
})
test('entry and byte budgets evict old content and never retain oversized projections',()=>{
  const read=statisticProjectionCache<string>(2,20);let calls=0
  const get=(key:string,value=key)=>read(key,()=>{calls++;return value})
  get('a');get('b');get('a');get('c');get('b');assert.equal(calls,4)
  get('large','x'.repeat(21));get('large','x'.repeat(21));assert.equal(calls,6)
})
