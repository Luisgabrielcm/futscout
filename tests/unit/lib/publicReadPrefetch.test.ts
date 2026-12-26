import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prefetchPublicRecords} from '../../../lib/publicReadPrefetch'
const inputs=Array.from({length:114},(_,i)=>i.toString(16).padStart(64,'0'))
test('prepared membership transport uses bounded batches instead of a query per block, preserving misses',async()=>{
  const calls:string[][]=[]
  const records=await prefetchPublicRecords(inputs,async keys=>{calls.push(keys);return keys.filter(key=>key!==inputs[5]).map(input=>({input,payload:input,digest:'digest',validUntil:'expiry'}))})
  assert.equal(calls.length,8);assert(calls.every(keys=>keys.length<=16));assert.equal(records.size,114);assert.equal(records.get(inputs[5]),null)
  assert.equal(records.get(inputs[113])?.payload,inputs[113])
})
test('invalid identities and over-budget cache entries cannot poison other readers or truncate the catalogue',async()=>{
  await assert.rejects(prefetchPublicRecords([inputs[0],inputs[0]],async()=>[]),/SCOPE/)
  await assert.rejects(prefetchPublicRecords([inputs[0]],async()=>[{input:inputs[1],payload:'x',digest:'x',validUntil:'x'}]),/IDENTITY/)
  const records=await prefetchPublicRecords(inputs.slice(0,16),async keys=>keys.map(input=>({input,payload:'x'.repeat(1_000_000),digest:'x',validUntil:'x'})))
  assert.equal(records.size,8);assert(!records.has(inputs[8]),'Remaining blocks must fall back to their normal full reader')
})
