import { accountAuth } from '../../../../lib/accounts/auth.server'
import { accountDatabase,verifyAccountDatabase } from '../../../../lib/accounts/database.server'
import { accountBody,accountFailure,accountResponse } from '../../../../lib/accounts/http.server'
import { requireSameOrigin,PRIVACY_VERSION,AccountError } from '../../../../lib/accounts/policy'
export async function POST(request:Request){try{
  requireSameOrigin(request,process.env.BETTER_AUTH_URL!);await verifyAccountDatabase();const session=await accountAuth().api.getSession({headers:request.headers}),body=await accountBody(request,1024)
  if(!session?.user.emailVerified)throw new AccountError('SIGN_IN_REQUIRED',401)
  if(body.accepted!==true||body.version!==PRIVACY_VERSION||process.env.ACCOUNT_LEGAL_REVIEW_VERSION!==PRIVACY_VERSION)throw new AccountError('TERMS_REVIEW_REQUIRED',403)
  await accountDatabase().$transaction(async tx=>{await tx.user.update({where:{id:session.user.id},data:{termsVersion:PRIVACY_VERSION,termsAcceptedAt:new Date()}});await tx.accountAudit.create({data:{userId:session.user.id,action:'TERMS_ACCEPTED_'+PRIVACY_VERSION}})})
  return accountResponse({status:'CONFIRMED'})
}catch(e){return accountFailure(e)}}
