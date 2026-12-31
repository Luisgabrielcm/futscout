import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../app/generated/accounts/client'
import { AccountError } from './policy'
import { createHash } from 'node:crypto'

let client:PrismaClient|undefined
export function accountDatabase() {
  const url=process.env.AUTH_DATABASE_URL
  if(!url||[process.env.DATABASE_URL,process.env.DIRECT_URL].includes(url))throw new AccountError('ACCOUNT_CONFIGURATION_UNAVAILABLE',503)
  client??=new PrismaClient({adapter:new PrismaPg({connectionString:url,max:3,connectionTimeoutMillis:8000,query_timeout:10000})})
  return client
}
export type AccountDatabase=ReturnType<typeof accountDatabase>
let verified:Promise<void>|undefined
export async function verifyAccountDatabase(){
  if(!verified)verified=(async()=>{
    const expected=process.env.AUTH_DATABASE_FINGERPRINT
    if(!expected||!/^[a-f0-9]{64}$/.test(expected))throw new AccountError('ACCOUNT_DATABASE_NOT_ATTESTED',503)
    const [identity]=await accountDatabase().$queryRaw<{cluster:string;oid:string}[]>`SELECT (pg_control_system()).system_identifier::text cluster,oid::text FROM pg_database WHERE datname=current_database()`
    if(createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex')!==expected)throw new AccountError('ACCOUNT_DATABASE_IDENTITY_CHANGED',503)
  })().catch(e=>{verified=undefined;throw e})
  return verified
}
