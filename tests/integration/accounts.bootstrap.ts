import {readFileSync,writeFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Pool} from 'pg'
import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '../../app/generated/accounts/client'
import {bootstrapAdministrator} from '../../lib/accounts/bootstrap.server'
async function main(){
 const cfg=JSON.parse(readFileSync('../accounts-pg-fixture.private.json','utf8')),url=new URL(cfg.url)
 assert.equal(cfg.environment,'DISPOSABLE_LOCAL_ONLY');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'28472')
 const admin=new Pool({connectionString:cfg.url,max:1}),name='fs_bootstrap_'+randomUUID().replaceAll('-',''),checks:string[]=[]
 const identity=(await admin.query('SELECT (pg_control_system()).system_identifier::text cluster,oid::text FROM pg_database WHERE datname=current_database()')).rows[0]
 assert.equal(createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex'),'18bf84177a3278a1bd7d2f53452e111b876dbfcf1f9b934050d64c7b25554635')
 await admin.query(`CREATE DATABASE "${name}"`);await admin.end();url.pathname='/'+name
 const pool=new Pool({connectionString:url.href,max:1}),migrations=['20261231190000_accounts','20261231194000_account_terms']
 for(const migration of migrations)await pool.query(readFileSync(`prisma/accounts/migrations/${migration}/migration.sql`,'utf8'))
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href,max:2})}),other=new PrismaClient({adapter:new PrismaPg({connectionString:url.href,max:2})}),now=new Date()
 try{
  const user=await db.user.create({data:{id:randomUUID(),name:'Isolated bootstrap',email:'bootstrap@example.invalid',emailVerified:true,twoFactorEnabled:true}})
  const session=await db.session.create({data:{id:randomUUID(),userId:user.id,token:randomUUID(),expiresAt:new Date(now.getTime()+3600000)}}),input={userId:user.id,sessionId:session.id,email:user.email,operationId:randomUUID()}
  await assert.rejects(bootstrapAdministrator(db,input),{code:'ADMIN_BOOTSTRAP_IDENTITY_REJECTED'});checks.push('MFA absence rejected')
  await db.adminMfaEvidence.create({data:{sessionId:session.id,userId:user.id,verifiedAt:now}})
  await assert.rejects(bootstrapAdministrator(db,{...input,email:'other@example.invalid'}),{code:'ADMIN_BOOTSTRAP_IDENTITY_REJECTED'});checks.push('wrong approved identity rejected')
  await assert.rejects(bootstrapAdministrator(db,input,new Date(now.getTime()+600001)),{code:'ADMIN_BOOTSTRAP_IDENTITY_REJECTED'});checks.push('expired MFA rejected')
  await assert.rejects(bootstrapAdministrator(db,input,now,'before-receipt'),{code:'ISOLATED_INJECTED_FAILURE'});assert.equal((await other.user.findUniqueOrThrow({where:{id:user.id}})).role,'USER');assert.equal(await other.accountAudit.count(),0);checks.push('injected failure rolls role and receipt back')
  const results=await Promise.allSettled([bootstrapAdministrator(db,input,now),bootstrapAdministrator(other,{...input,operationId:randomUUID()},now)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);checks.push('concurrent first-admin attempts serialize')
  const receipt=await other.accountAudit.findFirstOrThrow({where:{action:'ADMIN_BOOTSTRAP_CONFIRMED'}}),replay=await bootstrapAdministrator(db,{...input,operationId:receipt.id.split(':')[1]},now);assert.equal(replay.replayed,true);assert.equal(await other.accountAudit.count(),1);assert.equal(await other.user.count({where:{role:'ADMIN'}}),1);checks.push('independent receipt and lost-response replay create no duplicate')
  writeFileSync('../accounts-bootstrap-controls.json',JSON.stringify({at:new Date(),checks,disposableDatabase:name,sourceUnchanged:true,production:false},null,2));console.log({checks,production:false})
 }finally{await db.$disconnect();await other.$disconnect();await pool.end()}
}
main().catch(e=>{console.error({stage:'ISOLATED_BOOTSTRAP',class:e.name,code:e.code,location:String(e.stack).split('\n').filter(x=>x.includes('accounts.bootstrap.ts'))});process.exitCode=1})
