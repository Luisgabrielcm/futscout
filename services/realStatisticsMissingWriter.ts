import type {Prisma,PrismaClient} from '../app/generated/prisma/client'
import{realStatisticDataHash}from'../lib/realStatisticDigest.server'

export type MissingRealStatisticPlan={playerId:string;eaId:string;expectedApiFootballId:number;expectedBirthDate:string;expectedPlayerUpdatedAt:string;expectedExistingKey:null;data:Omit<Prisma.PlayerRealLifeStatUncheckedCreateInput,'id'|'playerId'|'createdAt'|'updatedAt'>;provenance:{provider:'API_FOOTBALL';observedAt:string;sourceSha256:string;apiPlayerId:number;season:number;coverage:'PARTIAL_SEASON_SNAPSHOT'}}
/** Reuses the existing season/team/competition statistic table. No legacy sync
 * import, API calls, player updates, upsert or replacement of prior statistics. */
export function createMissingRealStatisticsWriter(db:Pick<PrismaClient,'$transaction'>){
 return async(input:readonly MissingRealStatisticPlan[])=>{
  const plans=structuredClone(input),key=(p:MissingRealStatisticPlan)=>[p.playerId,p.data.season,p.data.apiTeamId,p.data.apiLeagueId].join(':')
  if(!plans.length||plans.length>100||new Set(plans.map(key)).size!==plans.length)throw Error('REAL_STATISTIC_BATCH_INVALID')
  const counts=['appearances','lineups','minutes','goals','assists','shots','shotsOnTarget','passes','keyPasses','tackles','interceptions','duels','duelsWon','dribbles','dribblesSuccess','foulsDrawn','foulsCommitted','yellowCards','redCards'] as const
  for(const p of plans){const d=p.data,source=p.provenance;if(p.expectedExistingKey!==null||source.provider!=='API_FOOTBALL'||source.coverage!=='PARTIAL_SEASON_SNAPSHOT'||!Number.isFinite(Date.parse(source.observedAt))||!/^[a-f0-9]{64}$/.test(source.sourceSha256)||source.apiPlayerId!==p.expectedApiFootballId||source.season!==d.season||!Number.isSafeInteger(d.season)||!Number.isSafeInteger(d.apiTeamId)||!Number.isSafeInteger(d.apiLeagueId)||!d.teamName.trim()||!d.competitionName.trim()||d.passAccuracy!=null)throw Error('REAL_STATISTIC_PROVENANCE_REQUIRED');for(const field of counts){const n=d[field];if(n!=null&&(!Number.isSafeInteger(n)||n<0))throw Error('REAL_STATISTIC_COUNT_INVALID')}if(d.rating!=null&&(!Number.isFinite(d.rating)||d.rating<0||d.rating>10))throw Error('REAL_STATISTIC_RATING_INVALID')}
  return db.$transaction(async tx=>{
   await tx.$executeRawUnsafe("SET LOCAL lock_timeout='5s'")
   const ids=[...new Set(plans.map(p=>p.playerId))].sort()
   await tx.$queryRawUnsafe('SELECT id FROM "Player" WHERE id=ANY($1::text[]) ORDER BY id FOR SHARE',ids)
   const players=await tx.player.findMany({where:{id:{in:ids}},select:{id:true,externalId:true,apiFootballId:true,dateOfBirth:true,updatedAt:true,eaImportVisibility:true}})
   const prior=await tx.playerRealLifeStat.findMany({where:{playerId:{in:ids}}})
   for(const p of plans){const r=players.find(r=>r.id===p.playerId);if(!r||r.externalId!==p.eaId||r.apiFootballId!==p.expectedApiFootballId||r.dateOfBirth?.toISOString().slice(0,10)!==p.expectedBirthDate||r.updatedAt.toISOString()!==p.expectedPlayerUpdatedAt||r.eaImportVisibility!=='PUBLIC')throw Error('REAL_STATISTIC_PLAYER_CAS_CONFLICT');if(prior.some(r=>r.playerId===p.playerId&&r.season===p.data.season&&r.apiTeamId===p.data.apiTeamId&&r.apiLeagueId===p.data.apiLeagueId))throw Error('REAL_STATISTIC_ALREADY_EXISTS')}
   const result=await tx.playerRealLifeStat.createMany({data:plans.map(p=>({...p.data,playerId:p.playerId,id:['afstats-v1',Date.parse(p.provenance.observedAt),p.expectedApiFootballId,p.provenance.sourceSha256,realStatisticDataHash(p.data)].join(':')}))});if(result.count!==plans.length)throw Error('REAL_STATISTIC_INSERT_COUNT_CONFLICT')
   const rows=await tx.playerRealLifeStat.findMany({where:{playerId:{in:ids}}});const confirmed=plans.map(p=>{const r=rows.find(r=>r.playerId===p.playerId&&r.season===p.data.season&&r.apiTeamId===p.data.apiTeamId&&r.apiLeagueId===p.data.apiLeagueId);if(!r||Object.entries(p.data).some(([key,v])=>r[key as keyof typeof r]!==v))throw Error('REAL_STATISTIC_READ_BACK_CONFLICT');return{id:r.id,playerId:r.playerId,season:r.season,apiTeamId:r.apiTeamId,apiLeagueId:r.apiLeagueId}})
   return{rows:confirmed,retries:0 as const}
  },{isolationLevel:'Serializable',maxWait:5000,timeout:30000})
 }
}
