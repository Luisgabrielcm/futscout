import {Pool,type PoolClient} from 'pg'
import {localReadPoolOptions} from './localReadPoolDiagnostics'
import {beforeTransportDeadline,transportDeadlineError} from './readTransportDeadline'

// A dead idle socket can still be present in a transaction gateway's client pool.
// Probe before BEGIN; only connection acquisition is retried, never caller SQL.
export async function acquireVerifiedReadClient(connect:()=>Promise<PoolClient>,budgetMs=1500):Promise<PoolClient> {
  const deadline=performance.now()+Math.max(0,budgetMs)
  for(let attempt=0;attempt<2;attempt++){
    let client:PoolClient|undefined
    const probeError=()=>{/* query rejection below owns this pre-BEGIN transport failure. */}
    try{
      if(performance.now()>=deadline)throw transportDeadlineError()
      client=await beforeTransportDeadline(connect(),deadline,late=>{try{late.release(true)}catch{/* Already closed. */}})
      client.on?.('error',probeError)
      // A separate 750-ms query timer classified queued healthy connections as
      // dead under load. The probe now shares the existing acquisition budget.
      await beforeTransportDeadline(client.query({text:'SELECT 1'}),deadline)
      return client
    }
    catch(error){if(client){try{client.release(true)}catch{/* Already closed; preserve the transport error. */}}const e=error as Error&{code?:string};const transient=['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE','08006','57P01','57P02'].includes(e.code??'')||/^(?:Connection terminated|Connection timeout|timeout expired|Query read timeout)/i.test(e.message);if(attempt===1||!transient)throw error}
    finally{client?.removeListener?.('error',probeError)}
  }
  throw Error('LOCAL_READ_POOL_ACQUISITION_UNREACHABLE')
}

export function localReadVerifiedPool(connectionString:string,env:Readonly<Record<string,string|undefined>>=process.env):Pool|undefined {
  const options=localReadPoolOptions(env)
  if(options.max===undefined)return undefined
  const pool=new Pool({connectionString,...options}),connect=pool.connect.bind(pool) as ()=>Promise<PoolClient>
  pool.connect=((callback?: (error:Error|null,client?:PoolClient,release?:(error?:Error|boolean)=>void)=>void)=>{
    const pending=acquireVerifiedReadClient(connect)
    if(callback){void pending.then(client=>callback(null,client,client.release.bind(client)),error=>callback(error));return}
    return pending
  }) as Pool['connect']
  return pool
}
