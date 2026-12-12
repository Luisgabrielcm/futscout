import type{PrismaClient}from'../app/generated/prisma/client'
export type MissingPhotoPlan={playerId:string;eaId:string;apiFootballId:number;expectedBirthDate:string;expectedPlayerUpdatedAt:string;expectedImageUrl:null;imageUrl:string;sha256:string;visualDecision:'PORTRAIT_CONFIRMED'}
/** Consumes exact provider URLs after separate bounded HTTP/visual validation.
 * Existing references cannot be replaced. The renderer retains onError fallback. */
export function createMissingPlayerPhotoWriter(db:Pick<PrismaClient,'$transaction'>){return async(input:readonly MissingPhotoPlan[])=>{
 const rows=structuredClone(input);if(!rows.length||rows.length>25||new Set(rows.map(r=>r.playerId)).size!==rows.length)throw Error('PHOTO_BATCH_INVALID')
 for(const r of rows){if(r.expectedImageUrl!==null||r.visualDecision!=='PORTRAIT_CONFIRMED'||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.apiFootballId)||r.apiFootballId<=0)throw Error('PHOTO_VALIDATION_REQUIRED');const u=new URL(r.imageUrl);if(u.origin!=='https://media.api-sports.io'||u.pathname!=='/football/players/'+r.apiFootballId+'.png'||u.search||u.hash||u.username||u.password)throw Error('PHOTO_EXACT_PROVIDER_URL_REQUIRED')}
 return db.$transaction(async tx=>{for(const r of rows){const changed=await tx.player.updateMany({where:{id:r.playerId,externalId:r.eaId,apiFootballId:r.apiFootballId,dateOfBirth:new Date(r.expectedBirthDate+'T00:00:00Z'),updatedAt:new Date(r.expectedPlayerUpdatedAt),imageUrl:null,eaImportVisibility:'PUBLIC'},data:{imageUrl:r.imageUrl}});if(changed.count!==1)throw Error('PHOTO_MISSING_ONLY_CAS_CONFLICT')}return{players:rows.length,retries:0 as const}},{isolationLevel:'Serializable',maxWait:5000,timeout:10000})
}}
