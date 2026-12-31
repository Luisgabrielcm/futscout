import { accountAuth, requireAccount } from '../../../../lib/accounts/auth.server'
import { accountDatabase } from '../../../../lib/accounts/database.server'
import { accountBody,accountFailure,accountResponse } from '../../../../lib/accounts/http.server'
import { requireSameOrigin,AccountError } from '../../../../lib/accounts/policy'
export async function GET(request:Request){try{
  const session=await requireAccount(request),sessions=await accountDatabase().session.findMany({where:{userId:session.user.id,expiresAt:{gt:new Date()}},select:{id:true,userAgent:true,createdAt:true,updatedAt:true,expiresAt:true},orderBy:{updatedAt:'desc'},take:100})
  return accountResponse({sessions:sessions.map(s=>({...s,current:s.id===session.session.id}))})
}catch(e){return accountFailure(e)}}
export async function POST(request:Request){try{
  requireSameOrigin(request,process.env.BETTER_AUTH_URL!);const session=await requireAccount(request),body=await accountBody(request,4096),db=accountDatabase()
  if(body.action==='revoke-others'){await accountAuth().api.revokeOtherSessions({headers:request.headers});await db.accountAudit.create({data:{userId:session.user.id,action:'OTHER_SESSIONS_REVOKED'}});return accountResponse({status:'CONFIRMED'})}
  if(body.action==='revoke-session'){
    const owned=typeof body.id==='string'?await db.session.findFirst({where:{id:body.id,userId:session.user.id}}):null
    if(!owned||owned.id===session.session.id)throw new AccountError('SESSION_NOT_AVAILABLE',404)
    await accountAuth().api.revokeSession({headers:request.headers,body:{token:owned.token}});return accountResponse({status:'CONFIRMED'})
  }
  throw new AccountError('INVALID_ACTION')
}catch(e){return accountFailure(e)}}
