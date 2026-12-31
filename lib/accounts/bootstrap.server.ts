import {timingSafeEqual} from 'node:crypto'
import type {AccountDatabase} from './database.server'
import {AccountError} from './policy'
/** Separate server-side administrator authorization, never derived from signup fields. */
export function bootstrapAuthorization(received:string|null,env:Record<string,string|undefined>){
 const secret=env.ACCOUNT_ADMIN_BOOTSTRAP_SECRET
 if(env.ACCOUNT_ADMIN_BOOTSTRAP_ENABLED!=='1'||!secret||secret.length<32||!env.ACCOUNT_ADMIN_BOOTSTRAP_EMAIL)throw new AccountError('ADMIN_BOOTSTRAP_UNAVAILABLE',503)
 const a=Buffer.from(secret),b=Buffer.from(received??'')
 if(a.length!==b.length||!timingSafeEqual(a,b))throw new AccountError('ADMIN_BOOTSTRAP_REJECTED',403)
 return env.ACCOUNT_ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase()
}
export async function bootstrapAdministrator(db:AccountDatabase,input:{userId:string;sessionId:string;email:string;operationId:string},now=new Date(),inject?:'before-receipt'){
 if(!/^[a-f0-9-]{36}$/.test(input.operationId))throw new AccountError('INVALID_OPERATION')
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(19991,2)::text`
  const user=await tx.user.findUnique({where:{id:input.userId}}),session=await tx.session.findUnique({where:{id:input.sessionId}}),proof=await tx.adminMfaEvidence.findUnique({where:{sessionId:input.sessionId}})
  if(!user?.emailVerified||user.email.toLowerCase()!==input.email||!user.twoFactorEnabled||session?.userId!==user.id||session.expiresAt<=now||!proof||proof.userId!==user.id||now.getTime()-proof.verifiedAt.getTime()<0||now.getTime()-proof.verifiedAt.getTime()>600000)throw new AccountError('ADMIN_BOOTSTRAP_IDENTITY_REJECTED',403)
  const id='account-admin-bootstrap:'+input.operationId,prior=await tx.accountAudit.findUnique({where:{id}})
  if(prior){if(prior.userId!==user.id||prior.action!=='ADMIN_BOOTSTRAP_CONFIRMED')throw new AccountError('IDEMPOTENCY_CONFLICT',409);return {id,status:'CONFIRMED',at:prior.at,replayed:true}}
  if(await tx.user.count({where:{role:'ADMIN'}}))throw new AccountError('ADMIN_BOOTSTRAP_ALREADY_COMPLETED',409)
  await tx.user.update({where:{id:user.id},data:{role:'ADMIN'}})
  if(inject==='before-receipt')throw new AccountError('ISOLATED_INJECTED_FAILURE',503)
  const receipt=await tx.accountAudit.create({data:{id,userId:user.id,action:'ADMIN_BOOTSTRAP_CONFIRMED',at:now}})
  return{id,status:'CONFIRMED',at:receipt.at,replayed:false}
 },{maxWait:3000,timeout:10000})
}
