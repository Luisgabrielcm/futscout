import { NextResponse } from 'next/server'
import { PRIVATE_HEADERS } from '../../../../lib/accounts/policy'
export async function GET(request:Request){
  const url=new URL(request.url),token=url.searchParams.get('token'),locale=url.searchParams.get('locale')==='en'?'en':'pt',origin=process.env.BETTER_AUTH_URL
  if(!origin||!token||! /^[a-zA-Z0-9_-]{20,512}$/.test(token))return new Response(null,{status:400,headers:PRIVATE_HEADERS})
  const response=NextResponse.redirect(new URL(`/${locale}/conta/redefinir-senha`,origin))
  for(const [k,v]of Object.entries(PRIVATE_HEADERS))response.headers.set(k,v)
  response.headers.set('Referrer-Policy','no-referrer')
  response.cookies.set('fs_password_recovery',token,{httpOnly:true,secure:new URL(origin).protocol==='https:',sameSite:'lax',path:'/api/account/reset-password',maxAge:15*60})
  return response
}
