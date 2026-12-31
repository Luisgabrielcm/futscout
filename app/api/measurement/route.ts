import {NextRequest,NextResponse} from 'next/server'
import {randomUUID} from 'node:crypto'
import {accountDatabase,verifyAccountDatabase} from '../../../lib/accounts/database.server'
import {accountAuth,accountEnabled} from '../../../lib/accounts/auth.server'
import {accountBody,accountFailure} from '../../../lib/accounts/http.server'
import {AccountError,PRIVATE_HEADERS,requireSameOrigin} from '../../../lib/accounts/policy'
import {audienceInput} from '../../../lib/accounts/analytics'
import {recordAudience} from '../../../lib/accounts/analytics.server'
import {consumeAccountRate} from '../../../lib/accounts/throttle.server'
const uuid=(x:string|undefined)=>x&&/^[a-f0-9-]{36}$/.test(x)?x:undefined
export async function POST(request:NextRequest){try{
 if(!accountEnabled()||process.env.ACCOUNT_ANALYTICS_ENABLED!=='1')throw new AccountError('MEASUREMENT_UNAVAILABLE',503)
 requireSameOrigin(request,process.env.BETTER_AUTH_URL!);await verifyAccountDatabase();const body=await accountBody(request,4096),db=accountDatabase(),secure=new URL(request.url).protocol==='https:'
 if(body.choice==='denied'){
  const visitor=uuid(request.cookies.get('fs_audience_visitor')?.value);if(visitor)await db.audienceVisitor.deleteMany({where:{id:visitor}})
  const response=NextResponse.json({status:'DISABLED'},{headers:PRIVATE_HEADERS});for(const key of ['fs_audience_visitor','fs_audience_session','fs_audience_consent'])response.cookies.set(key,'',{path:'/',maxAge:0,httpOnly:true,sameSite:'lax',secure});return response
 }
 if(body.choice==='granted'){const response=NextResponse.json({status:'CONFIRMED'},{headers:PRIVATE_HEADERS});response.cookies.set('fs_audience_consent','granted',{path:'/',maxAge:60*86400,httpOnly:true,sameSite:'lax',secure});return response}
 if(request.cookies.get('fs_audience_consent')?.value!=='granted')throw new AccountError('CONSENT_REQUIRED',403)
 if(/bot|crawler|spider|headless/i.test(request.headers.get('user-agent')??''))return NextResponse.json({status:'IGNORED'},{headers:PRIVATE_HEADERS})
 const input=audienceInput(body);if(!input)throw new AccountError('INVALID_EVENT')
 const visitorId=uuid(request.cookies.get('fs_audience_visitor')?.value)??randomUUID(),sessionId=uuid(request.cookies.get('fs_audience_session')?.value)??randomUUID()
 const rate=await consumeAccountRate(db,process.env.BETTER_AUTH_SECRET!,'measurement:'+visitorId,{window:60,max:90});if(!rate.allowed)throw new AccountError('RATE_LIMITED',429)
 const auth=await accountAuth().api.getSession({headers:request.headers}),country=process.env.VERCEL==='1'?request.headers.get('x-vercel-ip-country'):null,source=['direct','search','social','referral'].includes(body.source)?body.source:'direct'
 await recordAudience(db,input,{visitorId,sessionId,accountId:auth?.user.id,country:country&&/^[A-Z]{2}$/.test(country)?country:undefined,device:/Mobile|Android|iPhone/i.test(request.headers.get('user-agent')??'')?'mobile':'desktop',source})
 const response=NextResponse.json({status:'CONFIRMED'},{headers:PRIVATE_HEADERS});for(const [key,value,maxAge]of [['fs_audience_visitor',visitorId,60*86400],['fs_audience_session',sessionId,1800]] as const)response.cookies.set(key,value,{path:'/',maxAge,httpOnly:true,sameSite:'lax',secure});return response
 }catch(e){return accountFailure(e)}}
