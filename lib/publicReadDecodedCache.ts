/** Bounded private templates; callers always own the objects they receive.
 * Keys may be used only after authenticating a record's bytes and expiry. */
export function createPublicReadDecodedCache(maxEntries=128,maxBytes=8*1024*1024){
  if(!Number.isSafeInteger(maxEntries)||maxEntries<1||maxEntries>128||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>8*1024*1024)
    throw Error('PUBLIC_READ_DECODE_BUDGET')
  const entries=new Map<string,{value:unknown;bytes:number}>()
  let bytes=0
  return function read<T>(key:string,fill:()=>{value:T;bytes:number}):T{
    const hit=entries.get(key)
    if(hit){
      entries.delete(key);entries.set(key,hit)
      return structuredClone(hit.value) as T
    }
    const fresh=fill()
    if(!Number.isSafeInteger(fresh.bytes)||fresh.bytes<0)throw Error('PUBLIC_READ_DECODE_WEIGHT')
    if(fresh.bytes<=maxBytes){
      // Store a separate template so neither the fill owner nor the consumer
      // can mutate data subsequently returned to another request.
      const value=structuredClone(fresh.value)
      while(entries.size>=maxEntries||bytes+fresh.bytes>maxBytes){
        const first=entries.keys().next().value!
        bytes-=entries.get(first)!.bytes;entries.delete(first)
      }
      entries.set(key,{value,bytes:fresh.bytes});bytes+=fresh.bytes
    }
    return fresh.value
  }
}
