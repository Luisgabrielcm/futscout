import { accountAuth, accountEnabled } from '../../../../lib/accounts/auth.server'
import { accountFailure, accountResponse } from '../../../../lib/accounts/http.server'
import { accountAvatar } from '../../../../lib/accounts/policy'
import { accountDatabase,verifyAccountDatabase } from '../../../../lib/accounts/database.server'
export const runtime='nodejs'
export async function GET(request:Request){try{if(!accountEnabled())return accountResponse({enabled:false,user:null});await verifyAccountDatabase();const session=await accountAuth().api.getSession({headers:request.headers});if(!session)return accountResponse({enabled:true,user:null});const u=await accountDatabase().user.findUnique({where:{id:session.user.id}});if(!u)return accountResponse({enabled:true,user:null});return accountResponse({enabled:true,user:{id:u.id,name:u.name,email:u.email,emailVerified:u.emailVerified,image:accountAvatar(u.image),createdAt:u.createdAt,locale:u.locale,role:u.role,plan:u.plan,twoFactorEnabled:u.twoFactorEnabled,termsVersion:u.termsVersion}})}catch(e){return accountFailure(e)}}
