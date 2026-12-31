import {requireAccount} from '../../../../../lib/accounts/auth.server'
import {accountDatabase} from '../../../../../lib/accounts/database.server'
import {bootstrapAuthorization,bootstrapAdministrator} from '../../../../../lib/accounts/bootstrap.server'
import {accountBody,accountFailure,accountResponse} from '../../../../../lib/accounts/http.server'
import {AccountError,requireSameOrigin} from '../../../../../lib/accounts/policy'
export async function POST(request:Request){try{
 const email=bootstrapAuthorization(request.headers.get('x-futscout-bootstrap'),process.env)
 requireSameOrigin(request,process.env.BETTER_AUTH_URL!)
 const session=await requireAccount(request),body=await accountBody(request,512)
 if(typeof body.operationId!=='string')throw new AccountError('INVALID_OPERATION')
 return accountResponse(await bootstrapAdministrator(accountDatabase(),{userId:session.user.id,sessionId:session.session.id,email,operationId:body.operationId}))
 }catch(error){return accountFailure(error)}}
