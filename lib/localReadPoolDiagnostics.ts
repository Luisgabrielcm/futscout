import { createHash } from 'node:crypto'
import type { SqlDriverAdapterFactory, IsolationLevel } from '@prisma/driver-adapter-utils'

type Environment = Readonly<Record<string, string | undefined>>
type Pool = {totalCount:number;idleCount:number;waitingCount:number;on:(name:string,listener:()=>void)=>void}
export function localReadPoolOptions(env:Environment=process.env) {
  return env.VERCEL_ENV==='preview'&&env.CLUB_CONTEXTS_PREVIEW_READ_ONLY==='1'&&env.FUTSCOUT_LOCAL_PROFILE_REVIEW==='1'
    ? {max:4,connectionTimeoutMillis:1500,idleTimeoutMillis:5000,maxLifetimeSeconds:30,keepAlive:true,keepAliveInitialDelayMillis:1000} : {}
}
/** Opt-in localhost diagnostics: no SQL, parameters, credentials or URL are logged. */
export function localReadPoolDiagnostics(factory:SqlDriverAdapterFactory,connectionString:string,env:Environment=process.env):SqlDriverAdapterFactory {
  if(env.VERCEL_ENV!=='preview'||env.CLUB_CONTEXTS_PREVIEW_READ_ONLY!=='1'||env.FUTSCOUT_LOCAL_PROFILE_REVIEW!=='1')return factory
  const id=Math.random().toString(36).slice(2,10),start=performance.now(),u=new URL(connectionString)
  const log=(event:string,extra:Record<string,unknown>={})=>console.info('LOCAL_READ_POOL '+JSON.stringify({id,event,pid:process.pid,ms:Math.round(performance.now()-start),...extra}))
  log('constructed',{host:u.hostname,port:u.port||'5432',configurationSha256:createHash('sha256').update(connectionString).digest('hex')})
  return {provider:factory.provider,adapterName:factory.adapterName,async connect(){
    log('connect.start');const base=await factory.connect();log('connect.end')
    const pool=(base as unknown as {underlyingDriver?:()=>Pool}).underlyingDriver?.()
    const counts=()=>pool?{total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount}:{}
    if(pool)for(const event of ['connect','acquire','release','remove','error'])pool.on(event,()=>log('pool.'+event,counts()))
    return new Proxy(base,{get(target,key){const method=Reflect.get(target,key)
      if(key==='startTransaction')return async(isolation?:IsolationLevel)=>{log('transaction.acquire.start',counts());try{const tx=await target.startTransaction(isolation);log('transaction.acquire.end',counts());return tx}catch(error){const e=error as Error&{code?:string};log('transaction.acquire.error',{...counts(),code:e.code,message:e.message.replace(/postgres(?:ql)?:\/\/\S+/gi,'[REDACTED]')});throw error}}
      return typeof method==='function'?method.bind(target):method
    }})
  }}
}
