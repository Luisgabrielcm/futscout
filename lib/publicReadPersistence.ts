import type {PoolClient} from 'pg'
import type {PublicReadRecord} from './publicReadProjection'
export type PreparedPublicRead={revision:string;kind:string;input:string;record:PublicReadRecord}

/** Cache only, inside the caller's existing transaction. Bound both records and
 * wire bytes; verify every immutable digest after insert/conflict resolution. */
export async function persistPublicReadBatch(db:Pick<PoolClient,'query'>,entries:readonly PreparedPublicRead[]){
  let offset=0
  while(offset<entries.length){
    const batch:PreparedPublicRead[]=[];let bytes=0
    while(offset<entries.length&&batch.length<16){
      const item=entries[offset],size=Buffer.byteLength(item.record.payload)
      if(batch.length&&bytes+size>512000)break
      batch.push(item);bytes+=size;offset++
    }
    const expected=new Map(batch.map(e=>[JSON.stringify([e.revision,e.kind,e.input]),e.record.digest]))
    if(expected.size!==batch.length)throw Error('PUBLIC_COMPILE_DUPLICATE_RECORD')
    await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
      SELECT revision,kind,input_hash,payload,payload_digest,valid_until::timestamptz FROM jsonb_to_recordset($1::jsonb)
      AS incoming(revision text,kind text,input_hash text,payload text,payload_digest text,valid_until text)
      ON CONFLICT DO NOTHING`,[JSON.stringify(batch.map(e=>({revision:e.revision,kind:e.kind,input_hash:e.input,
        payload:e.record.payload,payload_digest:e.record.digest,valid_until:e.record.validUntil})))])
    const {rows}=await db.query<{revision:string;kind:string;input_hash:string;payload_digest:string}>(`
      SELECT p.revision,p.kind,p.input_hash,p.payload_digest FROM futscout_read.public_projection p
      JOIN jsonb_to_recordset($1::jsonb) AS wanted(revision text,kind text,input_hash text)
      ON p.revision=wanted.revision AND p.kind=wanted.kind AND p.input_hash=wanted.input_hash`,
    [JSON.stringify(batch.map(e=>({revision:e.revision,kind:e.kind,input_hash:e.input})))])
    if(rows.length!==batch.length||new Set(rows.map(r=>JSON.stringify([r.revision,r.kind,r.input_hash]))).size!==expected.size||rows.some(r=>expected.get(JSON.stringify([r.revision,r.kind,r.input_hash]))!==r.payload_digest))
      throw Error('PUBLIC_COMPILE_NONDETERMINISTIC_RESULT')
  }
}
