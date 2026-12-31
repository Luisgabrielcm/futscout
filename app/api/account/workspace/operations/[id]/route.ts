import { requireWorkspaceAccount } from '../../../../../../lib/accounts/auth.server'
import { accountDatabase } from '../../../../../../lib/accounts/database.server'
import { accountFailure,accountResponse } from '../../../../../../lib/accounts/http.server'
export const runtime='nodejs'
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{const session=await requireWorkspaceAccount(request),{id}=await params;const row=await accountDatabase().personalOperation.findUnique({where:{userId_id:{userId:session.user.id,id}}});return accountResponse(row?{status:'CONFIRMED',id:row.id,revision:row.revision}:{status:'NOT_FOUND'})}catch(e){return accountFailure(e)}}
