/** Explicitly invoked disposable PostgreSQL tests. Never loads catalogue environment. */
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '../../app/generated/accounts/client'
import {personalOperation,readPersonalWorkspace} from '../../lib/accounts/workspace.server'
import {emptyPersonalDocument} from '../../lib/accounts/document'
import {consumeAccountRate} from '../../lib/accounts/throttle.server'
import {createAccountAuth} from '../../lib/accounts/authFactory'

async function main(){
 const config=JSON.parse(readFileSync(resolve('../accounts-pg-fixture.private.json'),'utf8')),u=new URL(config.url)
 assert.equal(config.environment,'DISPOSABLE_LOCAL_ONLY');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.port,'28472');assert.equal(u.pathname,'/fs_accounts_fixture')
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:config.url,max:4,connectionTimeoutMillis:3000,query_timeout:10000})}),independent=new PrismaClient({adapter:new PrismaPg({connectionString:config.url,max:2,connectionTimeoutMillis:3000,query_timeout:10000})})
 const checks:{name:string;ms:number}[]=[],at=new Date().toISOString(),run=randomUUID(),owner='test-'+run,other='other-'+run
 const check=async(name:string,fn:()=>Promise<void>)=>{const start=performance.now();try{await fn();checks.push({name,ms:performance.now()-start})}catch(error){const e=error as {name:string;code?:string;meta?:{code?:string;message?:string}};console.error({control:name,ms:performance.now()-start,class:e.name,code:e.code,sqlCode:e.meta?.code,sqlMessage:e.meta?.message});throw error}}
 try{
  const [identity]=await db.$queryRaw<{cluster:string;oid:string}[]>`SELECT (pg_control_system()).system_identifier::text cluster,oid::text FROM pg_database WHERE datname=current_database()`
  const fingerprint=createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex');assert.equal(fingerprint,'18bf84177a3278a1bd7d2f53452e111b876dbfcf1f9b934050d64c7b25554635')
  await db.user.createMany({data:[{id:owner,name:'Isolated A',email:`${run}@example.invalid`,emailVerified:true},{id:other,name:'Isolated B',email:`b-${run}@example.invalid`,emailVerified:true}]})
  const document=emptyPersonalDocument();document.favorites.GAME=['erling-haaland'];document.preferences.locale='en'
  const op={id:randomUUID(),expectedRevision:0,kind:'replace',document}
  await check('commit lost response reconciled by independent connection and same operation',async()=>{
   await personalOperation(db,owner,op)
   const receipt=await independent.personalOperation.findUniqueOrThrow({where:{userId_id:{userId:owner,id:op.id}}});assert.equal(receipt.revision,1)
   assert.equal((await readPersonalWorkspace(independent,owner)).revision,1)
   assert.equal((await independent.user.findUniqueOrThrow({where:{id:owner}})).locale,'en')
   assert.equal((await personalOperation(independent,owner,op)).replayed,true)
   assert.equal(await independent.personalOperation.count({where:{userId:owner}}),1)
   await assert.rejects(personalOperation(db,owner,{...op,document:emptyPersonalDocument()}),{code:'IDEMPOTENCY_CONFLICT'})
  })
  await check('injected failure rolls back document and receipt atomically',async()=>{
   const id=randomUUID(),changed=emptyPersonalDocument();changed.preferences.locale='pt';await assert.rejects(personalOperation(db,owner,{...op,id,expectedRevision:1,document:changed},'before-receipt'),{code:'ISOLATED_INJECTED_FAILURE'})
   assert.equal((await readPersonalWorkspace(independent,owner)).revision,1);assert.equal(await independent.personalOperation.count({where:{userId:owner,id}}),0)
   assert.equal((await independent.user.findUniqueOrThrow({where:{id:owner}})).locale,'en')
  })
  await check('concurrent stale revisions admit exactly one writer',async()=>{
   const result=await Promise.allSettled([personalOperation(db,owner,{...op,id:randomUUID(),expectedRevision:1}),personalOperation(independent,owner,{...op,id:randomUUID(),expectedRevision:1})]);assert.equal(result.filter(x=>x.status==='fulfilled').length,1);assert.equal(result.filter(x=>x.status==='rejected'&&x.reason.code==='REVISION_CONFLICT').length,1)
   assert.equal((await readPersonalWorkspace(independent,owner)).revision,2)
  })
  await check('owner scoping hides another user workspace and receipts',async()=>{
   assert.equal((await readPersonalWorkspace(independent,other)).revision,0);assert.equal(await independent.personalOperation.findUnique({where:{userId_id:{userId:other,id:op.id}}}),null)
  })
  await check('rate limit remains atomic across two independent clients',async()=>{
   const key='isolated-'+run,now=Date.now(),results=await Promise.all(Array.from({length:12},(_,i)=>consumeAccountRate(i%2?db:independent,config.secret,key,{window:60,max:5},now)));assert.equal(results.filter(x=>x.allowed).length,5)
   assert.equal((await consumeAccountRate(db,config.secret,key,{window:60,max:5},now+60001)).allowed,true)
  })
  await check('real auth adapter requires email verification and does not implicitly grant admin',async()=>{
   const messages:{to:string;url:string}[]=[],origin='http://localhost:3187',auth=createAccountAuth(db,{origin,secret:config.secret,google:{clientId:'isolated.invalid',clientSecret:'isolated-test'},send:async(to,_subject,url)=>{messages.push({to,url})}}),email=`auth-${run}@example.invalid`,password='Isolated-only-password-479!'
   const request=async(path:string,body:unknown)=>auth.handler(new Request(origin+'/api/auth/'+path,{method:'POST',headers:{origin,'content-type':'application/json','x-futscout-client-ip':'127.0.0.1'},body:JSON.stringify(body)}))
   const signup=await request('sign-up/email',{name:'Isolated User',email,password,role:'ADMIN',plan:'PREMIUM'});assert.equal(signup.status,200);assert.equal(messages.length,1)
   const user=await independent.user.findUniqueOrThrow({where:{email}});assert.equal(user.emailVerified,false);assert.equal(user.role,'USER');assert.equal(user.plan,'FREE')
   const blocked=await request('sign-in/email',{email,password});assert.equal(blocked.status,403)
   const verify=await auth.handler(new Request(messages[0].url));assert.ok([200,302].includes(verify.status));assert.equal((await independent.user.findUniqueOrThrow({where:{email}})).emailVerified,true)
   const login=await request('sign-in/email',{email,password});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie')??'',/HttpOnly/i);assert.match(login.headers.get('set-cookie')??'',/SameSite=Lax/i)
   assert.equal(await independent.adminMfaEvidence.count({where:{userId:user.id}}),0)
  })
  writeFileSync(resolve('../accounts-postgres-controls.json'),JSON.stringify({at,completedAt:new Date(),fingerprint,postgres:'14.24',checks,production:false},null,2));console.log({fingerprint,checks,production:false})
 }finally{await db.$disconnect();await independent.$disconnect()}
}
main().catch(error=>{console.error({stage:'ISOLATED_ACCOUNT_CONTROLS',class:error.name,code:error.code,assertionFailed:error.code==='ERR_ASSERTION'});process.exitCode=1})
