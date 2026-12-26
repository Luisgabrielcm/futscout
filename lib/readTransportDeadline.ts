type Scheduler={later:(callback:()=>void,ms:number)=>unknown;afterIO:(callback:()=>void)=>unknown;cancelLater:(handle:unknown)=>void;cancelAfterIO:(handle:unknown)=>void}
const scheduler:Scheduler={later:(f,ms)=>setTimeout(f,ms),afterIO:f=>setImmediate(f),cancelLater:h=>clearTimeout(h as ReturnType<typeof setTimeout>),cancelAfterIO:h=>clearImmediate(h as ReturnType<typeof setImmediate>)}
export function transportDeadlineError(){return Object.assign(Error('Connection verification deadline exceeded'),{code:'ETIMEDOUT'})}

/** One acquisition deadline, including retries. Let already queued socket I/O
 * complete before treating an event-loop-delayed timer as transport failure. */
export function beforeTransportDeadline<T>(pending:Promise<T>,deadline:number,onLate?:(value:T)=>void,timers:Scheduler=scheduler):Promise<T>{
  return new Promise((resolve,reject)=>{
    let settled=false,check:unknown
    const finish=(success:boolean,value:unknown)=>{
      if(settled)return
      settled=true;timers.cancelLater(timer);if(check!==undefined)timers.cancelAfterIO(check)
      if(success)resolve(value as T);else reject(value)
    }
    const timer=timers.later(()=>{check=timers.afterIO(()=>finish(false,transportDeadlineError()))},Math.max(0,deadline-performance.now()))
    pending.then(value=>{if(settled)onLate?.(value);else finish(true,value)},error=>finish(false,error))
  })
}
