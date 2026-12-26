import type {PublicReadRecord} from './publicReadProjection'

/** Bounded transport only: readers still validate each digest, expiry and source bookend. */
export async function prefetchPublicRecords(inputs:readonly string[],load:(keys:string[])=>Promise<(PublicReadRecord&{input:string})[]>) {
  if(inputs.length>500||new Set(inputs).size!==inputs.length||inputs.some(input=>!/^[a-f0-9]{64}$/.test(input)))throw Error('PUBLIC_READ_PREFETCH_SCOPE')
  const records=new Map<string,PublicReadRecord|null>();let bytes=0
  for(let offset=0;offset<inputs.length;offset+=16){
    const batch=inputs.slice(offset,offset+16),wanted=new Set(batch),seen=new Set<string>(),rows=await load(batch)
    for(const row of rows){
      if(!wanted.has(row.input)||seen.has(row.input))throw Error('PUBLIC_READ_PREFETCH_IDENTITY')
      seen.add(row.input);bytes+=Buffer.byteLength(row.payload)
      if(bytes>8_000_000)return records // Remaining entries use the original reader; no truncation of public data.
      records.set(row.input,{payload:row.payload,digest:row.digest,validUntil:row.validUntil})
    }
    for(const input of batch)if(!seen.has(input))records.set(input,null)
  }
  return records
}
