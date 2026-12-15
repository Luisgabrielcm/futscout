import {Pool,type PoolClient} from 'pg'
import {localReadPoolOptions} from './localReadPoolDiagnostics'

// A dead idle socket can still be present in a transaction gateway's client pool.
// Probe before BEGIN; only connection acquisition is retried, never caller SQL.
export async function acquireVerifiedReadClient(connect:()=>Promise<PoolClient>):Promise<PoolClient> {
  for(let attempt=0;attempt<2;attempt++){
    let client:PoolClient|undefined
    const probeError=()=>{/* query rejection below owns this pre-BEGIN transport failure. */}
    // pg supports the per-query timeout at runtime; QueryConfig's declarations
    // omit it, so keep the documented driver extension on a structural variable.
    try{client=await connect();client.on?.('error',probeError);const healthCheck={text:'SELECT 1',query_timeout:750};await client.query(healthCheck);return client}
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
