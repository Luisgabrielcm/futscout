type Scheduler={later:(callback:()=>void,ms:number)=>unknown;afterIO:(callback:()=>void)=>unknown;cancelLater:(handle:unknown)=>void;cancelAfterIO:(handle:unknown)=>void}
const scheduler:Scheduler={later:(f,ms)=>setTimeout(f,ms),afterIO:f=>setImmediate(f),cancelLater:h=>clearTimeout(h as ReturnType<typeof setTimeout>),cancelAfterIO:h=>clearImmediate(h as ReturnType<typeof setImmediate>)}
export function transportDeadlineError(){return Object.assign(Error('Connection verification deadline exceeded'),{code:'ETIMEDOUT'})}

/** One acquisition deadline, including retries. Let already queued socket I/O
 * complete before treating an event-loop-delayed timer as transport failure. */
export function beforeTransportDeadline<T>(pending:Promise<T>,deadline:number,onLate?:(value:T)=>void,timers:Scheduler=scheduler):Promise<T>{
  return new Promise((resolve,reject)=>{
    let settled=false,check:unknown,timer:unknown
    const finish=(success:boolean,value:unknown)=>{
      if(settled)return
      settled=true;timers.cancelLater(timer);if(check!==undefined)timers.cancelAfterIO(check)
      if(success)resolve(value as T);else reject(value)
    }
    const queueCheck=()=>{check=timers.afterIO(()=>{
      check=undefined
      if(settled)return
      // Timers can wake before the fractional monotonic deadline. Do not turn
      // that early wake-up into a transport failure or another acquisition.
      const remaining=deadline-performance.now()
      if(remaining>0)timer=timers.later(queueCheck,Math.ceil(remaining))
      else finish(false,transportDeadlineError())
    })}
    timer=timers.later(queueCheck,Math.max(0,Math.ceil(deadline-performance.now())))
    pending.then(value=>{if(settled)onLate?.(value);else finish(true,value)},error=>finish(false,error))
  })
}
