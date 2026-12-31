import {accountBody} from './http.server'
import {PRIVATE_HEADERS,requireSameOrigin,sanitizedAuthResult,AccountError} from './policy'
/** Shared hosted handler and integration-test boundary. Cookie credentials never enter JSON. */
export async function accountAuthHttp(request:Request,options:{origin:string;clientIp:string;handler:(request:Request)=>Promise<Response>}){
 const headers=new Headers(request.headers);headers.delete('x-futscout-client-ip');headers.set('x-futscout-client-ip',options.clientIp)
 let incoming:Request
 if(request.method==='POST'){
  requireSameOrigin(request,options.origin)
  const body=await accountBody(request,16384)
  if(new URL(request.url).pathname.match(/\/(sign-up\/email|update-user)$/)&&('name' in body)&&(typeof body.name!=='string'||!body.name.trim()||body.name.length>80||/[\u0000-\u001f\u007f]/.test(body.name)))throw new AccountError('INVALID_ACCOUNT_NAME')
  headers.delete('content-length');incoming=new Request(request.url,{method:'POST',headers,body:JSON.stringify(body)})
 }else incoming=new Request(request,{headers})
 const response=await options.handler(incoming),out=new Headers(response.headers)
 for(const [key,value]of Object.entries(PRIVATE_HEADERS))out.set(key,value)
 out.delete('set-auth-token');out.delete('set-auth-jwt');out.delete('authorization')
 if(!out.get('content-type')?.includes('application/json'))return new Response(response.body,{status:response.status,headers:out})
 const body=sanitizedAuthResult(await response.json());out.delete('content-length');out.delete('content-encoding')
 return new Response(JSON.stringify(body),{status:response.status,headers:out})
}
