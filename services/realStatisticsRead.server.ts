import 'server-only'
import { cache } from 'react'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { projectRealStatistics, type RealStatisticRow, type RealStatisticView } from '../lib/realStatistics'
import { verifyRealStatisticEvidence } from '../lib/realStatisticDigest.server'
import { REAL_STAT_METRICS } from '../lib/realStatisticComparison'
import { cachedRealStatistics, mergeRealStatisticObservations } from '../lib/realStatisticCache'

type SourcePlayer={id:string;apiFootballId?:number|null;dateOfBirth?:Date|null;realLifeStats:RealStatisticRow[]}
/** No network access. Cache reads use the existing team/season unique index and are bounded. */
export async function projectPlayerRealStatistics(players:readonly SourcePlayer[]):Promise<Map<string,RealStatisticView[]>> {
  if(players.length>24)throw Error('REAL_STATISTIC_BATCH_LIMIT')
  const pairs=new Map<string,{apiTeamId:number;season:number}>()
  for(const player of players)if(player.apiFootballId&&player.dateOfBirth)for(const row of player.realLifeStats??[])if(row.apiTeamId!=null)pairs.set(row.apiTeamId+':'+row.season,{apiTeamId:row.apiTeamId,season:row.season})
  let caches:{players:unknown;fetchedAt:Date}[]=[]
  if(pairs.size&&pairs.size<=128)try{caches=await prisma.apiFootballTeamRosterCache.findMany({where:{OR:[...pairs.values()]},select:{players:true,fetchedAt:true}})}catch{console.warn('REAL_STATISTIC_CACHE_READ_UNAVAILABLE')}
  return new Map(players.map(player=>{
    const base=projectRealStatistics((player.realLifeStats??[]).map(row=>({...row,evidenceVerified:verifyRealStatisticEvidence(row)})))
    const observations:RealStatisticView[]=[]
    if(player.apiFootballId&&player.dateOfBirth){const expected={apiId:player.apiFootballId,birthDate:player.dateOfBirth.toISOString().slice(0,10)}
      for(const source of caches){if(!Array.isArray(source.players))continue;for(const entry of source.players){if(!entry||typeof entry!=='object'||Array.isArray(entry)||!('player' in entry))continue
        const identity=entry.player;if(!identity||typeof identity!=='object'||Array.isArray(identity)||!('id' in identity)||identity.id!==player.apiFootballId)continue
        const digest=createHash('sha256').update(JSON.stringify(entry)).digest('hex')
        observations.push(...cachedRealStatistics(entry,expected,source.fetchedAt.toISOString(),digest).filter(candidate=>{
          const previous=player.realLifeStats?.find(row=>row.season===candidate.season&&row.apiTeamId===candidate.apiTeamId&&row.apiLeagueId===candidate.apiLeagueId)
          if(!previous||verifyRealStatisticEvidence(previous))return true
          const raw=previous as unknown as Record<string,unknown>
          return REAL_STAT_METRICS.every(([key])=>raw[key]==null||candidate[key]==null||raw[key]===candidate[key])
        }))
      }}
    }
    return [player.id,mergeRealStatisticObservations(base,observations)]
  }))
}
/** Shared indexed reader for comparisons, club/league/statistical views and future Scout IA. */
export const readPlayerRealStatistics=cache(async(ids:readonly string[])=>{
  const unique=[...new Set(ids)];if(unique.length>24)throw Error('REAL_STATISTIC_BATCH_LIMIT')
  if(!unique.length)return new Map<string,RealStatisticView[]>()
  const players=await prisma.player.findMany({where:{id:{in:unique},eaImportVisibility:'PUBLIC'},select:{id:true,apiFootballId:true,dateOfBirth:true,realLifeStats:{orderBy:[{season:'desc'},{id:'asc'}]}}})
  return projectPlayerRealStatistics(players)
})
