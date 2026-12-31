import { accountAuth } from '../../../../lib/accounts/auth.server'
import { accountFailure } from '../../../../lib/accounts/http.server'
import { verifyAccountDatabase } from '../../../../lib/accounts/database.server'
import {accountAuthHttp} from '../../../../lib/accounts/authHttp'

export const runtime='nodejs'
async function handle(request:Request){try{
  await verifyAccountDatabase()
  return accountAuthHttp(request,{origin:process.env.BETTER_AUTH_URL!,handler:accountAuth().handler,clientIp:process.env.VERCEL==='1'?(request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()??'127.0.0.1'):'127.0.0.1'})
}catch(error){return accountFailure(error)}}
export const GET=handle,POST=handle
