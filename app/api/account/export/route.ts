import {createHash} from 'node:crypto'
import {requireAccount} from '../../../../lib/accounts/auth.server'
import {accountDatabase} from '../../../../lib/accounts/database.server'
import {emptyPersonalDocument,personalDocument} from '../../../../lib/accounts/document'
import {accountFailure} from '../../../../lib/accounts/http.server'
import {AccountError,PRIVATE_HEADERS} from '../../../../lib/accounts/policy'
export const runtime='nodejs'
export const maxDuration=60
export async function GET(request:Request){try{
 const session=await requireAccount(request)
 if(Date.now()-session.session.createdAt.getTime()>10*60*1000)throw new AccountError('FRESH_SIGN_IN_REQUIRED',403)
 const db=accountDatabase(),encoder=new TextEncoder();let resume:(()=>void)|undefined,cancelled=false
 const stream=new ReadableStream<Uint8Array>({
  start(controller){
   const send=async(text:string)=>{if(cancelled)throw Error('EXPORT_CANCELLED');controller.enqueue(encoder.encode(text));if((controller.desiredSize??1)<=0)await new Promise<void>(resolve=>{resume=resolve});if(cancelled)throw Error('EXPORT_CANCELLED')}
   void(async()=>{try{await db.$transaction(async tx=>{
    await tx.$executeRaw`SET TRANSACTION READ ONLY`
    const user=await tx.user.findUniqueOrThrow({where:{id:session.user.id},select:{id:true,name:true,email:true,emailVerified:true,createdAt:true,locale:true,plan:true,termsVersion:true,termsAcceptedAt:true}}),workspace=await tx.personalWorkspace.findUnique({where:{userId:user.id}}),providers=await tx.account.findMany({where:{userId:user.id},select:{providerId:true,accountId:true,createdAt:true}})
    const head={revision:workspace?.revision??0,document:workspace?personalDocument(workspace.document):emptyPersonalDocument()}
    await send(JSON.stringify({version:1,exportedAt:new Date(),user,workspace:head,providers}).slice(0,-1)+',"measurement":{"events":[')
    let cursor:{at:Date;id:string}|undefined,count=0,first=true;const hash=createHash('sha256')
    for(;;){const page=await tx.audienceEvent.findMany({where:{accountId:user.id,...(cursor?{OR:[{at:{gt:cursor.at}},{at:cursor.at,id:{gt:cursor.id}}]}:{})},select:{id:true,type:true,path:true,context:true,at:true,activeMs:true},take:500,orderBy:[{at:'asc'},{id:'asc'}]});if(!page.length)break
     for(const event of page){const raw=JSON.stringify(event);hash.update(raw+'\n');await send((first?'':',')+raw);first=false;count++}const last=page.at(-1)!;cursor={at:last.at,id:last.id}
    }
    await send(`],"count":${count},"sha256":${JSON.stringify(hash.digest('hex'))},"hashFormat":"event-json-plus-newline-v1","complete":true}}`)
   },{isolationLevel:'RepeatableRead',maxWait:3000,timeout:55000});controller.close()}catch{if(!cancelled)controller.error(new Error('EXPORT_NOT_COMPLETED'))}})()
  },
  pull(){const next=resume;resume=undefined;next?.()},
  cancel(){cancelled=true;const next=resume;resume=undefined;next?.()},
 })
 return new Response(stream,{headers:{...PRIVATE_HEADERS,'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="futscout-account.json"'}})
 }catch(e){return accountFailure(e)}}
