import { requireWorkspaceAccount } from '../../../../lib/accounts/auth.server'
import { accountDatabase } from '../../../../lib/accounts/database.server'
import { accountBody,accountFailure,accountResponse } from '../../../../lib/accounts/http.server'
import { requireSameOrigin } from '../../../../lib/accounts/policy'
import { personalOperation,readPersonalWorkspace } from '../../../../lib/accounts/workspace.server'
export const runtime='nodejs'
export async function GET(request:Request){try{const session=await requireWorkspaceAccount(request);return accountResponse(await readPersonalWorkspace(accountDatabase(),session.user.id))}catch(e){return accountFailure(e)}}
export async function POST(request:Request){try{requireSameOrigin(request,process.env.BETTER_AUTH_URL!);const session=await requireWorkspaceAccount(request);return accountResponse(await personalOperation(accountDatabase(),session.user.id,await accountBody(request)))}catch(e){return accountFailure(e)}}
