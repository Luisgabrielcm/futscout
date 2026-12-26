import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {PoolClient} from 'pg'
import {persistPublicReadBatch,type PreparedPublicRead} from '../../../lib/publicReadPersistence'
const entries=(n:number):PreparedPublicRead[]=>Array.from({length:n},(_,i)=>({revision:'a'.repeat(64),kind:'fixture',input:String(i).padStart(64,'0'),record:{payload:'{}',digest:'b'.repeat(64),validUntil:'2027-01-01T00:00:00.000Z'}}))
function fixture(corrupt=false){
 const calls:{sql:string;rows:unknown[]}[]=[]
 const db={query:async(sql:string,args:string[])=>{
  const rows=JSON.parse(args[0]);calls.push({sql,rows})
  return {rows:sql.includes('SELECT p.revision')?rows.map((r:object)=>({...r,payload_digest:corrupt?'c'.repeat(64):'b'.repeat(64)})):[]}
 }} as unknown as Pick<PoolClient,'query'>
 return {db,calls}
}
test('prepared cache persistence batches records and verifies every expected identity/digest',async()=>{
 const f=fixture();await persistPublicReadBatch(f.db,entries(33))
 assert.equal(f.calls.length,6);assert.deepEqual(f.calls.filter(c=>c.sql.startsWith('INSERT')).map(c=>c.rows.length),[16,16,1])
 await assert.rejects(persistPublicReadBatch(fixture(true).db,entries(2)),/NONDETERMINISTIC/)
 await assert.rejects(persistPublicReadBatch(f.db,[entries(1)[0],entries(1)[0]]),/DUPLICATE/)
})
test('wire batches split large records without truncation',async()=>{
 const rows=entries(3);rows.forEach(r=>{r.record.payload='x'.repeat(300000)})
 const f=fixture();await persistPublicReadBatch(f.db,rows)
 assert.equal(f.calls.filter(c=>c.sql.startsWith('INSERT')).length,3)
 assert(f.calls.filter(c=>c.sql.startsWith('INSERT')).every(c=>(c.rows[0] as {payload:string}).payload.length===300000))
})
