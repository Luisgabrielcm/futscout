import { createHash } from 'node:crypto'
import type { AccountDatabase } from './database.server'
import { emptyPersonalDocument, importPersonalDocument, personalDocument } from './document'
import { AccountError } from './policy'
import type { Prisma } from '../../app/generated/accounts/client'

export async function readPersonalWorkspace(db:AccountDatabase,userId:string){const row=await db.personalWorkspace.findUnique({where:{userId}});return {revision:row?.revision??0,document:row?personalDocument(row.document):emptyPersonalDocument()}}
export async function personalOperation(db:AccountDatabase,userId:string,raw:unknown,inject?:'before-receipt') {
  const r=raw as {id?:unknown;expectedRevision?:unknown;kind?:unknown;document?:unknown}
  if(!r||typeof r.id!=='string'||!/^[a-f0-9-]{36}$/.test(r.id)||!Number.isSafeInteger(r.expectedRevision)||(r.expectedRevision as number)<0||!['replace','import'].includes(r.kind as string))throw new AccountError('INVALID_OPERATION')
  const document=personalDocument(r.document),requestHash=createHash('sha256').update(JSON.stringify([r.expectedRevision,r.kind,document])).digest('hex'),id=r.id
  return db.$transaction(async tx=>{
    await tx.personalWorkspace.upsert({where:{userId},create:{userId,document:emptyPersonalDocument() as unknown as Prisma.InputJsonValue},update:{}})
    await tx.$queryRaw`SELECT "userId" FROM "PersonalWorkspace" WHERE "userId"=${userId} FOR UPDATE`
    const prior=await tx.personalOperation.findUnique({where:{userId_id:{userId,id}}})
    if(prior){if(prior.requestHash!==requestHash)throw new AccountError('IDEMPOTENCY_CONFLICT',409);const head=await tx.personalWorkspace.findUniqueOrThrow({where:{userId}});return{receipt:{id,revision:prior.revision,status:'CONFIRMED'},revision:head.revision,document:personalDocument(head.document),replayed:true}}
    const current=await tx.personalWorkspace.findUniqueOrThrow({where:{userId}})
    if(current.revision!==r.expectedRevision)throw new AccountError('REVISION_CONFLICT',409)
    const merged=r.kind==='import'?importPersonalDocument(personalDocument(current.document),document,(kind,value)=>'import-'+createHash('sha256').update(JSON.stringify([kind,value])).digest('hex').slice(0,40)):{document,conflicts:[]}
    const revision=current.revision+1
    if(merged.document.preferences.locale)await tx.user.update({where:{id:userId},data:{locale:merged.document.preferences.locale}})
    await tx.personalWorkspace.update({where:{userId},data:{revision,document:merged.document as unknown as Prisma.InputJsonValue}})
    if(inject==='before-receipt')throw new AccountError('ISOLATED_INJECTED_FAILURE',503)
    await tx.personalOperation.create({data:{userId,id,requestHash,revision,kind:r.kind as string}})
    return{receipt:{id,revision,status:'CONFIRMED'},revision,document:merged.document,conflicts:merged.conflicts,replayed:false}
  },{maxWait:5000,timeout:10000})
}
