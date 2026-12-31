import { NextRequest,NextResponse } from 'next/server'
import { accountAuth } from '../../../../lib/accounts/auth.server'
import { accountBody,accountFailure } from '../../../../lib/accounts/http.server'
import { PRIVATE_HEADERS,requireSameOrigin,AccountError } from '../../../../lib/accounts/policy'
import { verifyAccountDatabase } from '../../../../lib/accounts/database.server'
export async function POST(request:NextRequest){try{
  requireSameOrigin(request,process.env.BETTER_AUTH_URL!)
  await verifyAccountDatabase()
  const {newPassword}=await accountBody(request,2048),token=request.cookies.get('fs_password_recovery')?.value
  if(!token||typeof newPassword!=='string'||newPassword.length<12||newPassword.length>128)throw new AccountError('RESET_NOT_AVAILABLE')
  await accountAuth().api.resetPassword({body:{newPassword,token}})
  const response=NextResponse.json({status:'CONFIRMED'},{headers:PRIVATE_HEADERS});response.cookies.set('fs_password_recovery','',{path:'/api/account/reset-password',maxAge:0,httpOnly:true,sameSite:'strict',secure:new URL(request.url).protocol==='https:'});return response
}catch(e){return accountFailure(e)}}
