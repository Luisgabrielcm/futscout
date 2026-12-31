import { AccountError, PRIVATE_HEADERS } from './policy'
export function accountResponse(body:unknown,status=200){return Response.json(body,{status,headers:PRIVATE_HEADERS})}
export function accountFailure(error:unknown){
 const e=error instanceof AccountError?error:new AccountError('ACCOUNT_REQUEST_FAILED',503)
 if(!(error instanceof AccountError)){const value=error as {name?:unknown;code?:unknown}|null,clean=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9_]{1,50}$/.test(x)?x:undefined;console.error({stage:'ACCOUNT_REQUEST',class:clean(value?.name)??'Error',code:clean(value?.code),status:503})}
 return accountResponse({error:e.code},e.status)
}
export async function accountBody(request:Request,max=270000){
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new AccountError('JSON_REQUIRED',415)
  if(Number(request.headers.get('content-length')??0)>max)throw new AccountError('BODY_LIMIT',413)
  const reader=request.body?.getReader(),chunks:Uint8Array[]=[];let bytes=0
  if(!reader)throw new AccountError('INVALID_JSON')
  try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>max){await reader.cancel();throw new AccountError('BODY_LIMIT',413)}chunks.push(part.value)}}finally{reader.releaseLock()}
  try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new AccountError('INVALID_JSON');return value}catch{throw new AccountError('INVALID_JSON')}
}
