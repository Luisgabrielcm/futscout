/** Coalesce only callers waiting for a FUTURE read. Once dispatched, a read
 * can never admit later callers: a publication may have committed meanwhile.
 * This is not a TTL cache and retains no completed result or failed promise. */
export function futureReadQueue<T>(read:()=>Promise<T>):()=>Promise<T> {
  let active=false
  let queued:{promise:Promise<T>;resolve:(value:T)=>void;reject:(error:unknown)=>void}|null=null
  function schedule() {
    void Promise.resolve().then(()=>{
      if(active||!queued)return
      const job=queued;queued=null;active=true
      void Promise.resolve().then(read).then(job.resolve,job.reject).finally(()=>{
        active=false;if(queued)schedule()
      })
    })
  }
  return ()=>{
    if(!queued){
      let resolve!:(value:T)=>void,reject!:(error:unknown)=>void
      const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no})
      queued={promise,resolve,reject};schedule()
    }
    return queued.promise
  }
}

/** Same future-only rule for identical identities. Idle entries are removed;
 * excess distinct keys bypass coalescing rather than retaining an unbounded map. */
export function keyedFutureReadQueue<T>(maxKeys=128){
  const entries=new Map<string,{users:number;read:()=>Promise<T>}>()
  return async(key:string,read:()=>Promise<T>):Promise<T>=>{
    let entry=entries.get(key)
    if(!entry){
      if(entries.size>=maxKeys)return read()
      entry={users:0,read:futureReadQueue(read)};entries.set(key,entry)
    }
    entry.users++
    try{return await entry.read()}
    finally{if(--entry.users===0&&entries.get(key)===entry)entries.delete(key)}
  }
}
