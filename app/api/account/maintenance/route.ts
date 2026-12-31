import {timingSafeEqual} from 'node:crypto'
import {accountDatabase,verifyAccountDatabase} from '../../../../lib/accounts/database.server'
import {accountEnabled} from '../../../../lib/accounts/auth.server'
import {accountBody,accountFailure,accountResponse} from '../../../../lib/accounts/http.server'
import {retainAccountData} from '../../../../lib/accounts/retention.server'
import {AccountError} from '../../../../lib/accounts/policy'
export async function POST(request:Request){try{
 if(!accountEnabled()||process.env.ACCOUNT_MAINTENANCE_ENABLED!=='1')throw new AccountError('ACCOUNT_MAINTENANCE_UNAVAILABLE',503)
 const expected=process.env.ACCOUNT_MAINTENANCE_SECRET,received=request.headers.get('authorization')??''
 if(!expected||expected.length<32)throw new AccountError('ACCOUNT_MAINTENANCE_UNAVAILABLE',503)
 const a=Buffer.from('Bearer '+expected),b=Buffer.from(received)
 if(a.length!==b.length||!timingSafeEqual(a,b))throw new AccountError('ACCOUNT_MAINTENANCE_AUTHENTICATION_REQUIRED',401)
 await verifyAccountDatabase();const {operationId}=await accountBody(request,512)
 if(typeof operationId!=='string')throw new AccountError('INVALID_OPERATION')
 // Schedule/executor configuration is a separate activation gate. Browser account
 // cookies and the catalogue writer cannot authorize this maintenance endpoint.
 return accountResponse(await retainAccountData(accountDatabase(),operationId))
 }catch(e){return accountFailure(e)}}
