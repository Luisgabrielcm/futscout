import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '../../app/generated/accounts/client'
import {createAccountAuth} from '../../lib/accounts/authFactory'
import {accountAuthHttp} from '../../lib/accounts/authHttp'
import {createOTP} from '@better-auth/utils/otp'
import {base32} from '@better-auth/utils/base32'
import {emptyPersonalDocument} from '../../lib/accounts/document'
import {recordAudience,audienceReport,metricWindow} from '../../lib/accounts/analytics.server'
import {audienceInput} from '../../lib/accounts/analytics'
import {retainAccountData} from '../../lib/accounts/retention.server'
import {personalOperation} from '../../lib/accounts/workspace.server'

async function main(){
 const cfg=JSON.parse(readFileSync(resolve('../accounts-pg-fixture.private.json'),'utf8')),url=new URL(cfg.url);assert.equal(cfg.environment,'DISPOSABLE_LOCAL_ONLY');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'28472')
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:cfg.url,max:3,connectionTimeoutMillis:3000,query_timeout:10000})}),other=new PrismaClient({adapter:new PrismaPg({connectionString:cfg.url,max:2,connectionTimeoutMillis:3000,query_timeout:10000})})
 const origin='https://accounts.isolated.test',messages:{url:string;subject:string}[]=[],run=randomUUID(),email=`security-${run}@example.invalid`,password='Isolated-passphrase-479!',checks:{name:string;ms:number}[]=[],jar=new Map<string,string>(),startedAt=new Date()
 const auth=createAccountAuth(db,{origin,secret:cfg.secret,google:{clientId:'fixture.invalid',clientSecret:'fixture.invalid'},send:async(_to,subject,url)=>{messages.push({subject,url})}})
 let stage='START'
 const check=async(name:string,fn:()=>Promise<void>)=>{stage=name;const start=performance.now();await fn();checks.push({name,ms:performance.now()-start})}
 const cookies=()=>[...jar].map(([k,v])=>k+'='+v).join('; ')
 const request=async(path:string,body?:unknown,options:{cookie?:string;method?:string}={})=>{const method=options.method??'POST',response=await accountAuthHttp(new Request(origin+'/api/auth/'+path,{method,headers:{origin,'content-type':'application/json',cookie:options.cookie??cookies(),'user-agent':'Isolated browser'},body:method==='POST'?JSON.stringify(body??{}):undefined}),{origin,clientIp:'192.0.2.'+(Number.parseInt(run.slice(0,2),16)%250+1),handler:auth.handler});for(const raw of response.headers.getSetCookie()){const pair=raw.split(';')[0],at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1))}return response}
 try{
  await check('verification, private HTTP body and secure persistent cookie',async()=>{
   assert.equal((await request('sign-up/email',{name:'Private Test',email,password})).status,200)
   await auth.handler(new Request(messages[0].url));assert.equal((await request('sign-in/email',{email,password,rememberMe:true})).status,200)
   const sessionResponse=await request('get-session',undefined,{method:'GET'}),serialized=await sessionResponse.text();assert.equal(sessionResponse.status,200);assert.equal(serialized.includes('"token"'),false);assert.equal(serialized.includes('"ipAddress"'),false);assert.match(sessionResponse.headers.get('cache-control')??'',/no-store/)
   const login=await request('sign-in/email',{email,password,rememberMe:true});const headers=login.headers.getSetCookie().join(';');assert.match(headers,/Secure/);assert.match(headers,/HttpOnly/);assert.match(headers,/Max-Age=2592000/);assert.equal((await login.json()).token,undefined)
  })
  const user=await db.user.findUniqueOrThrow({where:{email}})
  await check('absolute session expiry rejects the old cookie and renewal needs authentication',async()=>{
   const session=await auth.api.getSession({headers:new Headers({cookie:cookies()})});assert.ok(session)
   const shortened=new Date(Date.now()+28*86400000)
   await db.session.update({where:{id:session.session.id},data:{expiresAt:shortened,updatedAt:new Date(Date.now()-2*86400000)}})
   assert.ok(await auth.api.getSession({headers:new Headers({cookie:cookies()})}))
   assert.equal((await other.session.findUniqueOrThrow({where:{id:session.session.id}})).expiresAt.toISOString(),shortened.toISOString())
   const oldCookie=cookies();await db.session.update({where:{id:session.session.id},data:{expiresAt:new Date(Date.now()-1000)}})
   assert.equal(await auth.api.getSession({headers:new Headers({cookie:oldCookie})}),null)
   assert.equal((await request('sign-in/email',{email,password,rememberMe:true})).status,200)
   const renewed=await auth.api.getSession({headers:new Headers({cookie:cookies()})});assert.ok(renewed);assert.notEqual(renewed.session.id,session.session.id);assert.ok(+new Date(renewed.session.expiresAt)<=Date.now()+30*86400000)
   assert.equal(await auth.api.getSession({headers:new Headers({cookie:oldCookie})}),null)
  })
  await check('wrong origin and oversized body rejected before authentication',async()=>{
   await assert.rejects(accountAuthHttp(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin:'https://external.invalid','content-type':'application/json'},body:'{}'}),{origin,clientIp:'127.0.0.1',handler:auth.handler}),{code:'ORIGIN_REJECTED'})
   await assert.rejects(accountAuthHttp(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({value:'a'.repeat(17000)})}),{origin,clientIp:'127.0.0.1',handler:auth.handler}),{code:'BODY_LIMIT'})
  })
  await check('wrong MFA cannot create admin evidence; valid MFA creates session-bound evidence',async()=>{
   const enabled=await request('two-factor/enable',{password});assert.equal(enabled.status,200);const setup=await enabled.json();assert.ok(setup.totpURI);assert.equal(await other.adminMfaEvidence.count({where:{userId:user.id}}),0)
   const secret=new URL(setup.totpURI).searchParams.get('secret')!,code=await createOTP(base32.decode(secret)).totp(),wrong=code==='000000'?'111111':'000000'
   const bad=await request('two-factor/verify-totp',{code:wrong});assert.equal(bad.status,401);assert.equal(await other.adminMfaEvidence.count({where:{userId:user.id}}),0)
   const good=await request('two-factor/verify-totp',{code,trustDevice:false});assert.equal(good.status,200);assert.equal((await good.json()).token,undefined);assert.equal(await other.adminMfaEvidence.count({where:{userId:user.id}}),1)
   assert.equal((await other.user.findUniqueOrThrow({where:{id:user.id}})).role,'USER')
  })
  await check('workspace HTTP rejects stale-owner header and unauthenticated callers',async()=>{
   Object.assign(process.env,{ACCOUNTS_ENABLED:'1',AUTH_DATABASE_URL:cfg.url,AUTH_DATABASE_FINGERPRINT:'18bf84177a3278a1bd7d2f53452e111b876dbfcf1f9b934050d64c7b25554635',BETTER_AUTH_SECRET:cfg.secret,BETTER_AUTH_URL:origin,GOOGLE_CLIENT_ID:'fixture.invalid',GOOGLE_CLIENT_SECRET:'fixture.invalid',SMTP_HOST:'fixture.invalid',SMTP_USER:'fixture.invalid',SMTP_PASS:'fixture.invalid',AUTH_EMAIL_FROM:'fixture@example.invalid',ACCOUNT_LEGAL_REVIEW_VERSION:'accounts-draft-v1',ACCOUNT_CONTROLLER_NAME:'Isolated test',ACCOUNT_PRIVACY_CONTACT:'fixture@example.invalid'})
   await db.user.update({where:{id:user.id},data:{termsVersion:'accounts-draft-v1',termsAcceptedAt:new Date()}})
   const route=await import('../../app/api/account/workspace/route'),make=(owner:string,cookie:string)=>new Request(origin+'/api/account/workspace',{method:'POST',headers:{origin,'content-type':'application/json','x-futscout-account':owner,cookie},body:JSON.stringify({id:randomUUID(),expectedRevision:0,kind:'replace',document:emptyPersonalDocument()})})
   assert.equal((await route.POST(make('another-user',cookies()))).status,403);assert.equal((await route.POST(make(user.id,''))).status,401)
   assert.equal((await route.POST(make(user.id,cookies()))).status,200);assert.equal((await other.personalWorkspace.findUniqueOrThrow({where:{userId:user.id}})).revision,1)
   const admin=await import('../../lib/accounts/auth.server');await assert.rejects(admin.requireAccountAdmin(new Request(origin,{headers:{cookie:cookies()}})),{code:'ADMIN_FRESH_MFA_REQUIRED'})
  })
  await check('measurement rejects private payloads and deduplicates accepted events',async()=>{
   const at=new Date(),event=audienceInput({id:randomUUID(),type:'page_view',path:'/pt/jogadores/erling-haaland',context:'GAME',activeMs:0});assert.ok(event);assert.equal(audienceInput({...event,path:'/pt/conta'}),null);assert.equal(audienceInput({...event,path:'/pt/jogadores?q=private'}),null)
   const identity={visitorId:randomUUID(),sessionId:randomUUID(),accountId:user.id,device:'desktop',source:'direct'};assert.equal((await recordAudience(db,event,identity,at)).accepted,true);assert.equal((await recordAudience(other,event,identity,at)).accepted,false)
   const report=await audienceReport(other,metricWindow(new URLSearchParams({from:startedAt.toISOString(),to:new Date(Date.now()+1).toISOString()})));assert.ok(report.summary.pageViews>=1);assert.ok(report.summary.activeAccounts>=1);assert.equal(JSON.stringify(report).includes(email),false)
  })
  await check('analytics requires an independent admin role and fresh MFA; JSON and CSV stay aggregate',async()=>{
   await db.user.update({where:{id:user.id},data:{role:'ADMIN'}})
   try{const route=await import('../../app/api/account/admin/analytics/route'),response=await route.GET(new Request(origin+'/api/account/admin/analytics',{headers:{cookie:cookies()}}));assert.equal(response.status,200);const data=await response.json();assert.ok(data.summary.registeredAccounts>0);assert.equal(JSON.stringify(data).includes(email),false)
    const csv=await route.GET(new Request(origin+'/api/account/admin/analytics?format=csv',{headers:{cookie:cookies()}}));assert.equal(csv.status,200);assert.match(csv.headers.get('content-type')??'',/text\/csv/);assert.equal((await csv.text()).includes(email),false)
    const proof=await db.adminMfaEvidence.findFirstOrThrow({where:{userId:user.id}});await db.adminMfaEvidence.update({where:{sessionId:proof.sessionId},data:{verifiedAt:new Date(Date.now()-11*60000)}});assert.equal((await route.GET(new Request(origin+'/api/account/admin/analytics',{headers:{cookie:cookies()}}))).status,403)
   }finally{await db.user.update({where:{id:user.id},data:{role:'USER'}})}
  })
  await check('complete export uses one snapshot beyond 10000 events and excludes a concurrent insert',async()=>{
   const visitorId=randomUUID(),sessionId=randomUUID(),at=new Date()
   await db.audienceVisitor.create({data:{id:visitorId,firstSeen:at,lastSeen:at,expiresAt:new Date(at.getTime()+86400000)}})
   await db.audienceSession.create({data:{id:sessionId,visitorId,startedAt:at,lastSeen:at,locale:'pt',device:'desktop',source:'direct'}})
   for(let offset=0;offset<10005;offset+=1000)await db.audienceEvent.createMany({data:Array.from({length:Math.min(1000,10005-offset)},()=>({id:randomUUID(),sessionId,accountId:user.id,type:'page_view',path:'/pt',context:'GAME',at}))})
   const expected=await other.audienceEvent.count({where:{accountId:user.id}}),route=await import('../../app/api/account/export/route'),response=await route.GET(new Request(origin+'/api/account/export',{headers:{cookie:cookies()}}));assert.equal(response.status,200)
   const reader=response.body!.getReader(),first=await reader.read();assert.equal(first.done,false)
   const inserted=randomUUID();await other.audienceEvent.create({data:{id:inserted,sessionId,accountId:user.id,type:'page_view',path:'/pt',context:'GAME',at:new Date()}})
   const chunks=[first.value!];for(;;){const next=await reader.read();if(next.done)break;chunks.push(next.value)}const result=JSON.parse(Buffer.concat(chunks).toString('utf8'))
   assert.equal(result.measurement.complete,true);assert.equal(result.measurement.count,expected);assert.equal(result.measurement.events.length,expected);assert.equal(result.measurement.events.some((event:{id:string})=>event.id===inserted),false);assert.equal(JSON.stringify(result).includes(cfg.secret),false)
  })
  await check('retention failure rolls back and a confirmed cleanup reconciles idempotently',async()=>{
   const visitorId=randomUUID(),sessionId=randomUUID(),eventId=randomUUID(),at=new Date(Date.now()-91*86400000)
   await db.audienceVisitor.create({data:{id:visitorId,firstSeen:at,lastSeen:at,expiresAt:new Date(Date.now()+86400000)}})
   await db.audienceSession.create({data:{id:sessionId,visitorId,startedAt:at,lastSeen:at,locale:'pt',device:'desktop',source:'direct'}})
   await db.audienceEvent.create({data:{id:eventId,sessionId,type:'page_view',path:'/pt',context:'GAME',at}})
   await assert.rejects(retainAccountData(db,randomUUID(),new Date(),'before-receipt'),{code:'ISOLATED_INJECTED_FAILURE'});assert.ok(await other.audienceEvent.findUnique({where:{id:eventId}}))
   const id=randomUUID(),result=await retainAccountData(db,id);assert.equal(await other.audienceEvent.findUnique({where:{id:eventId}}),null)
   assert.equal((await retainAccountData(other,id)).receipt.id,result.receipt.id);assert.equal((await retainAccountData(other,id)).replayed,true)
   Object.assign(process.env,{ACCOUNT_MAINTENANCE_ENABLED:'1',ACCOUNT_MAINTENANCE_SECRET:cfg.secret})
   const maintenance=await import('../../app/api/account/maintenance/route'),make=(authorization:string)=>new Request(origin+'/api/account/maintenance',{method:'POST',headers:{authorization,'Content-Type':'application/json'},body:JSON.stringify({operationId:id})})
   assert.equal((await maintenance.POST(make('Bearer invalid'))).status,401);assert.equal((await maintenance.POST(make('Bearer '+cfg.secret))).status,200)
   const read=await maintenance.GET(new Request(origin+'/api/account/maintenance?operationId='+id,{headers:{authorization:'Bearer '+cfg.secret}}));assert.equal(read.status,200);assert.equal((await read.json()).receipt.id,result.receipt.id);assert.equal((await maintenance.GET(new Request(origin+'/api/account/maintenance?operationId='+id,{headers:{authorization:'Bearer invalid'}}))).status,401)
  })
  await check('password recovery token is one-use and revokes all sessions',async()=>{
   assert.equal((await request('request-password-reset',{email,redirectTo:origin+'/pt/conta/redefinir-senha'})).status,200)
   const message=messages.findLast(x=>x.subject.includes('reset password'))!;assert.ok(message);const token=new URL(message.url).searchParams.get('token')!;assert.ok(token)
   await auth.api.resetPassword({body:{token,newPassword:'New-isolated-password-937!'}})
   assert.equal(await other.session.count({where:{userId:user.id}}),0)
   await assert.rejects(auth.api.resetPassword({body:{token,newPassword:'Another-isolated-password-937!'}}))
   const revoked=await request('get-session',undefined,{method:'GET'});assert.equal(await revoked.json(),null)
  })
  await check('OAuth callback with invalid state never contacts Google or links an account',async()=>{
   const original=globalThis.fetch;let outbound=0
   globalThis.fetch=async()=>{outbound++;throw Error('ISOLATED_OUTBOUND_BLOCKED')}
   try{const result=await auth.handler(new Request(origin+'/api/auth/callback/google?state=invalid-isolated-state&code=invalid-isolated-code'));assert.ok([302,303,400,401].includes(result.status));assert.equal(outbound,0);const location=result.headers.get('location');assert.ok(!location||new URL(location,origin).origin===origin);assert.equal(await other.account.count({where:{userId:user.id,providerId:'google'}}),0)}finally{globalThis.fetch=original}
  })
  await check('verified deletion waits for confirmation and removes only the consenting owner',async()=>{
   const email=`delete-${run}@example.invalid`;assert.equal((await request('sign-up/email',{name:'Disposable deletion test',email,password})).status,200);await auth.handler(new Request(messages.at(-1)!.url));assert.equal((await request('sign-in/email',{email,password})).status,200)
   const deleting=await db.user.findUniqueOrThrow({where:{email}}),document=emptyPersonalDocument();document.favorites.REAL=['isolated-player'];await personalOperation(db,deleting.id,{id:randomUUID(),expectedRevision:0,kind:'replace',document})
   const visitorId=randomUUID(),sessionId=randomUUID(),at=new Date(),otherEvent=randomUUID()
   await db.audienceVisitor.create({data:{id:visitorId,firstSeen:at,lastSeen:at,expiresAt:new Date(at.getTime()+86400000)}});await db.audienceSession.create({data:{id:sessionId,visitorId,startedAt:at,lastSeen:at,locale:'pt',device:'desktop',source:'direct'}})
   await db.audienceEvent.createMany({data:[{id:randomUUID(),sessionId,accountId:deleting.id,type:'page_view',path:'/pt',context:'REAL',at},{id:otherEvent,sessionId,accountId:user.id,type:'page_view',path:'/pt',context:'GAME',at}]})
   assert.equal((await request('delete-user',{callbackURL:origin+'/pt'})).status,200);assert.ok(await other.user.findUnique({where:{id:deleting.id}}))
   const confirmation=messages.findLast(message=>message.subject.includes('confirm deletion'))!;assert.ok(confirmation);await auth.handler(new Request(confirmation.url,{headers:{cookie:cookies()}}))
   assert.equal(await other.user.findUnique({where:{id:deleting.id}}),null);assert.equal(await other.personalWorkspace.count({where:{userId:deleting.id}}),0);assert.equal(await other.personalOperation.count({where:{userId:deleting.id}}),0);assert.ok(await other.user.findUnique({where:{id:user.id}}))
   assert.equal(await other.audienceEvent.count({where:{accountId:deleting.id}}),0);assert.ok(await other.audienceEvent.findUnique({where:{id:otherEvent}}))
  })
  writeFileSync(resolve('../accounts-security-controls.json'),JSON.stringify({at:startedAt,completedAt:new Date(),checks,production:false},null,2));console.log({checks,production:false})
 }catch(error){const e=error as {name:string;code?:string};console.error({stage,class:e.name,code:e.code,assertionFailed:e.code==='ERR_ASSERTION'});process.exitCode=1}finally{await db.$disconnect();await other.$disconnect();if(process.env.AUTH_DATABASE_URL){const runtime=await import('../../lib/accounts/database.server');await runtime.accountDatabase().$disconnect()}}
}
main().catch(e=>{console.error({class:e.name,code:e.code});process.exitCode=1})
