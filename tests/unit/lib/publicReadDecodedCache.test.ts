import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createPublicReadDecodedCache} from '../../../lib/publicReadDecodedCache'
import {publicReadRecord,publicReadValue} from '../../../lib/publicReadProjection'

test('private templates detach both the fill owner and subsequent consumers, preserving native types',()=>{
 const read=createPublicReadDecodedCache(),value={date:new Date('2026-12-26'),map:new Map([['a',{n:1}]]),set:new Set([2]),missing:undefined,big:BigInt(2),negative:-0}
 read('a',()=>({value,bytes:50}));value.date.setUTCFullYear(2000);value.map.get('a')!.n=9
 const fresh=()=>{throw Error('UNEXPECTED_FILL')}
 const first=read<typeof value>('a',fresh)
 assert.equal(first.date.getUTCFullYear(),2026);assert.equal(first.map.get('a')!.n,1);assert(Object.is(first.negative,-0));assert.equal(first.big,BigInt(2));assert.equal(first.missing,undefined)
 first.date.setUTCFullYear(1999);first.map.clear();first.set.add(3)
 const next=read<typeof value>('a',fresh);assert.equal(next.date.getUTCFullYear(),2026);assert.equal(next.map.get('a')!.n,1);assert.deepEqual([...next.set],[2])
})
test('LRU eviction obeys both entry and uncompressed transport budgets; oversized values are never retained',()=>{
 const read=createPublicReadDecodedCache(2,10);let fills=0
 const take=(key:string,size=4)=>read(key,()=>({value:++fills,bytes:size}))
 assert.equal(take('a'),1);assert.equal(take('b'),2);assert.equal(take('a'),1);assert.equal(take('c'),3);assert.equal(take('b'),4)
 take('large',11);take('large',11);assert.equal(fills,6)
 take('d',8);take('b');assert.equal(fills,8)
})
test('every hit still authenticates bytes and expiry before returning a decoded template',()=>{
 const now=new Date('2026-12-26T10:00Z'),record=publicReadRecord({n:1},now)
 assert.deepEqual(publicReadValue(record,now),{value:{n:1}})
 assert.throws(()=>publicReadValue({...record,payload:record.payload+' '},now),/INTEGRITY/)
 assert.throws(()=>publicReadValue({...record,validUntil:'2026-12-28T00:00:00Z'},now),/INTEGRITY/)
 assert.equal(publicReadValue(record,new Date(record.validUntil)),null)
})
