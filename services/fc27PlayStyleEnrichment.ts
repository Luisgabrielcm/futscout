import type {PrismaClient} from '../app/generated/prisma/client'
import{snapshotPlayStyleId}from'../lib/playStyleSnapshot'

export const FC27_1199_SOURCE_SHA='1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864'
export type MissingPlayStylePlan={playerId:string;eaId:string;birthDate:string;sourceBirthDate?:string;identityCorroboration?:{sourceFullName:string;officialFullName:string;officialBirthDate:string;canonicalBirthDate:string;eaId:string;evidenceSha256:string};expectedUpdatedAt:string;expectedExistingPlayStyleCount:0;sourceBinarySha256:string;relations:{playStyleId:string;code:string;name:string;level:'normal'|'plus';evidenceIds:string[]}[]}
/** Missing-only enrichment from a separately reviewed, hash-bound semantic plan.
 * No definition creation, identity mutation, deletion or replacement. One outer
 * transaction per bounded batch; callers journal intent and independently read
 * committed relations. An unknown response is reconciled, never replayed. */
export function createMissingPlayStyleWriter(db:Pick<PrismaClient,'$transaction'>){
 return async(input:readonly MissingPlayStylePlan[])=>{
  const plans=structuredClone(input)
  if(!plans.length||plans.length>50||new Set(plans.map(p=>p.playerId)).size!==plans.length)throw Error('PLAYSTYLE_BATCH_LIMIT_OR_DUPLICATE')
  for(const p of plans){const proof=p.identityCorroboration;if(p.sourceBirthDate!==undefined&&p.sourceBirthDate!==p.birthDate&&!proof)throw Error('PLAYSTYLE_SOURCE_BIRTH_CORROBORATION_REQUIRED');if(proof&&(!p.sourceBirthDate||!/^\d{4}-\d\d-\d\d$/.test(p.sourceBirthDate)||!proof.sourceFullName.trim()||proof.sourceFullName!==proof.officialFullName||proof.officialBirthDate!==p.birthDate||proof.canonicalBirthDate!==p.birthDate||proof.eaId!==p.eaId||!/^[a-f0-9]{64}$/.test(proof.evidenceSha256)))throw Error('PLAYSTYLE_EXACT_CANONICAL_IDENTITY_REQUIRED')}
  for(const p of plans){if(p.sourceBinarySha256!==FC27_1199_SOURCE_SHA||p.expectedExistingPlayStyleCount!==0||!/^\d{4}-\d\d-\d\d$/.test(p.birthDate)||!Number.isFinite(Date.parse(p.expectedUpdatedAt))||!p.relations.length||new Set(p.relations.map(r=>r.playStyleId)).size!==p.relations.length)throw Error('PLAYSTYLE_SOURCE_OR_PLAN_INVALID');for(const r of p.relations)if(!['normal','plus'].includes(r.level)||!r.evidenceIds.length||r.evidenceIds.some(id=>!new RegExp('^'+(r.level==='plus'?'icontrait':'trait')+'[12]_[1-9][0-9]*$').test(id)))throw Error('PLAYSTYLE_EXPLICIT_LEVEL_EVIDENCE_REQUIRED')}
  return db.$transaction(async tx=>{
   await tx.$executeRawUnsafe("SET LOCAL lock_timeout='5s'")
   await tx.$queryRawUnsafe('SELECT id FROM "Player" WHERE id=ANY($1::text[]) ORDER BY id FOR SHARE',plans.map(p=>p.playerId))
   const players=await tx.player.findMany({where:{id:{in:plans.map(p=>p.playerId)}},select:{id:true,externalId:true,dateOfBirth:true,updatedAt:true,eaImportVisibility:true,_count:{select:{playStyles:true}}}})
   const defs=await tx.playStyle.findMany({where:{id:{in:[...new Set(plans.flatMap(p=>p.relations.map(r=>r.playStyleId)))]}}})
   for(const p of plans){const current=players.find(r=>r.id===p.playerId);if(!current||current.externalId!==p.eaId||current.eaImportVisibility!=='PUBLIC'||current.dateOfBirth?.toISOString().slice(0,10)!==p.birthDate||current.updatedAt.toISOString()!==p.expectedUpdatedAt||current._count.playStyles!==0)throw Error('PLAYSTYLE_PLAYER_CAS_CONFLICT');for(const r of p.relations){const d=defs.find(d=>d.id===r.playStyleId);if(!d||d.code!==r.code||d.name!==r.name)throw Error('PLAYSTYLE_DEFINITION_CONFLICT')}}
   const data=plans.flatMap(p=>p.relations.map(r=>({...(p.identityCorroboration?{id:snapshotPlayStyleId({playerId:p.playerId,code:r.code,level:r.level},p.identityCorroboration.evidenceSha256)}:{}),playerId:p.playerId,playStyleId:r.playStyleId,level:r.level})))
   const inserted=await tx.playerPlayStyle.createMany({data});if(inserted.count!==data.length)throw Error('PLAYSTYLE_INSERT_COUNT_CONFLICT')
   const read=await tx.playerPlayStyle.findMany({where:{playerId:{in:plans.map(p=>p.playerId)}}});if(read.length!==data.length||data.some(r=>!read.some(v=>v.playerId===r.playerId&&v.playStyleId===r.playStyleId&&v.level===r.level&&(!r.id||v.id===r.id))))throw Error('PLAYSTYLE_READ_BACK_CONFLICT')
   return{players:plans.length,relations:read.length,retries:0 as const}
  },{isolationLevel:'Serializable',maxWait:5000,timeout:30000})
 }
}
