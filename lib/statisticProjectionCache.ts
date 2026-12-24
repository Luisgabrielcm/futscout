import {createHash} from 'node:crypto'

function freeze<T>(value:T):T {
  if(value&&typeof value==='object'&&!Object.isFrozen(value)) {
    for(const child of Object.values(value))freeze(child)
    Object.freeze(value)
  }
  return value
}

/** Cache the pure derived view, never the mutable source lookup. Every request
 * still reads current source rows/cache versions. Any edit, deletion, identity
 * change or rollback therefore selects a different content key without a TTL. */
export function statisticProjectionCache<T>(maxEntries=256,maxSerializedBytes=1024*1024) {
  const entries=new Map<string,{value:T;bytes:number}>();let bytes=0
  return (input:unknown,project:()=>T):T=>{
    const source=JSON.stringify(input,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)
      ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value)
    const key=createHash('sha256').update('statistic-projection-v1\n'+source).digest('hex')
    const hit=entries.get(key)
    if(hit){entries.delete(key);entries.set(key,hit);return hit.value}
    const computed=project(),size=Buffer.byteLength(JSON.stringify(computed))
    if(size>maxSerializedBytes||maxEntries<1)return computed
    const value=freeze(structuredClone(computed))
    while(entries.size&&(entries.size>=maxEntries||bytes+size>maxSerializedBytes)) {
      const oldest=entries.keys().next().value!,row=entries.get(oldest)!
      entries.delete(oldest);bytes-=row.bytes
    }
    entries.set(key,{value,bytes:size});bytes+=size
    return value
  }
}
