import type {AccountDatabase} from './database.server'
import {AccountError} from './policy'
/** Dedicated account DB only. Called by an admitted maintenance executor, never page rendering. */
export async function retainAccountData(db:AccountDatabase,operationId:string,at=new Date(),inject?:'before-receipt'){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(operationId))throw new AccountError('INVALID_OPERATION')
 const old=new Date(at.getTime()-90*86400000),rate=new Date(at.getTime()-86400000)
 return db.$transaction(async tx=>{
  const [lock]=await tx.$queryRaw<{locked:boolean}[]>`SELECT pg_try_advisory_xact_lock(19991,1) locked`
  if(!lock.locked)throw new AccountError('ACCOUNT_MAINTENANCE_BUSY',409)
  const id='account-retention-v1:'+operationId,prior=await tx.accountAudit.findUnique({where:{id}})
  if(prior){if(prior.action!=='ACCOUNT_RETENTION_CONFIRMED')throw new AccountError('IDEMPOTENCY_CONFLICT',409);return{receipt:{id,status:'CONFIRMED',at:prior.at},counts:null,replayed:true}}
  const counts={
  visitors:(await tx.audienceVisitor.deleteMany({where:{expiresAt:{lt:at}}})).count,
  events:(await tx.audienceEvent.deleteMany({where:{at:{lt:old}}})).count,
  sessions:(await tx.session.deleteMany({where:{expiresAt:{lt:at}}})).count,
  verifications:(await tx.verification.deleteMany({where:{expiresAt:{lt:at}}})).count,
  rateLimits:(await tx.rateLimit.deleteMany({where:{lastRequest:{lt:BigInt(rate.getTime())}}})).count,
  audit:(await tx.accountAudit.deleteMany({where:{at:{lt:old},action:{not:'ACCOUNT_RETENTION_CONFIRMED'}}})).count,
  }
  if(inject==='before-receipt')throw new AccountError('ISOLATED_INJECTED_FAILURE',503)
  const receipt=await tx.accountAudit.create({data:{id,action:'ACCOUNT_RETENTION_CONFIRMED',at}})
  return{receipt:{id,status:'CONFIRMED',at:receipt.at},counts,replayed:false}
 },{maxWait:3000,timeout:10000})
}
