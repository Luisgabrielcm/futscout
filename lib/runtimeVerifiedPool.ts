import {Pool,type PoolClient} from 'pg'
import {acquireVerifiedReadClient} from './localReadVerifiedPool'
import {transportDeadlineError} from './readTransportDeadline'

/** Validate a reused idle transport before Prisma starts caller SQL. Never retry
 * caller statements: only the existing SELECT 1 probe may replace a dead socket. */
export function idleVerifiedConnector(connect:()=>Promise<PoolClient>,clock=Date.now,onReplacement=()=>{},budgetMs=8000) {
  const releasedAt=new WeakMap<PoolClient,number>()
  return async()=>{
    const started=performance.now()
    const borrowed=await connect()
    const last=releasedAt.get(borrowed)
    let client=borrowed
    if(last!==undefined&&clock()-last>=1000){
      const remaining=budgetMs-(performance.now()-started)
      if(remaining<=0){borrowed.release(true);throw transportDeadlineError()}
      let first:PoolClient|undefined=borrowed
      client=await acquireVerifiedReadClient(async()=>{
        if(first){const value=first;first=undefined;return value}
        return connect()
      },remaining)
      if(client!==borrowed)onReplacement()
    }
    const release=client.release
    client.release=(error?:Error|boolean)=>{releasedAt.set(client,clock());release.call(client,error)}
    return client
  }
}

/** Bound each function's frontend connections; retain the acquisition limit. */
export function runtimeVerifiedPool(connectionString:string,env:Readonly<Record<string,string|undefined>>=process.env):Pool|undefined {
  const url=new URL(connectionString)
  const production=env.VERCEL_ENV==='production'&&url.hostname==='pooled.db.prisma.io'
  const isolated=env.VERCEL_ENV!=='production'&&env.FUTSCOUT_PERF_LOCAL==='1'&&
    url.hostname==='127.0.0.1'&&url.port==='55438'&&url.pathname==='/perf_catalog_utf8'
  if(!production&&!isolated)return undefined
  const pool=new Pool({connectionString,max:2,connectionTimeoutMillis:8000})
  const connect=idleVerifiedConnector(pool.connect.bind(pool) as ()=>Promise<PoolClient>,Date.now,
    ()=>console.warn('FUTSCOUT_RUNTIME_POOL_REPLACED_STALE'))
  pool.connect=((callback?:(error:Error|null,client?:PoolClient,release?:(error?:Error|boolean)=>void)=>void)=>{
    const pending=connect()
    if(callback){void pending.then(client=>callback(null,client,client.release.bind(client)),error=>callback(error));return}
    return pending
  }) as Pool['connect']
  return pool
}
