/** Public dummy credentials, usable only in this disposable localhost fixture. */
import {readFileSync} from 'node:fs'
import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '../../app/generated/accounts/client'
import {createAccountAuth} from '../../lib/accounts/authFactory'
async function main(){const config=JSON.parse(readFileSync('../accounts-pg-fixture.private.json','utf8')),url=new URL(config.url);if(config.environment!=='DISPOSABLE_LOCAL_ONLY'||url.hostname!=='127.0.0.1'||url.port!=='28472'||url.pathname!=='/fs_accounts_fixture')throw Error('ISOLATION_REQUIRED');const db=new PrismaClient({adapter:new PrismaPg({connectionString:config.url,max:1})}),origin='http://127.0.0.1:3387',email='visual-review-20261231@example.invalid';try{
 if(await db.user.findUnique({where:{email}})){console.log({syntheticIdentityAlreadyPresent:true,production:false});return}
 let verification:string|undefined;const auth=createAccountAuth(db,{origin,secret:config.secret,google:{clientId:'fixture.invalid',clientSecret:'fixture.invalid'},send:async(_to,_subject,url)=>{verification=url}})
 const response=await auth.handler(new Request(origin+'/api/auth/sign-up/email',{method:'POST',headers:{origin,'Content-Type':'application/json','x-futscout-client-ip':'192.0.2.250'},body:JSON.stringify({name:'Conta sintética — ensaio',email,password:'Disposable-UI-example-only-2026!'})}));if(response.status!==200||!verification)throw Error('FIXTURE_SIGNUP_FAILED');await auth.handler(new Request(verification));await db.user.update({where:{email},data:{termsVersion:'accounts-draft-v1',termsAcceptedAt:new Date()}});console.log({syntheticIdentityCreated:true,production:false})
 }finally{await db.$disconnect()}}
main().catch(e=>{console.error({stage:'VISUAL_FIXTURE_SEED',class:e.name,code:e.code});process.exitCode=1})
