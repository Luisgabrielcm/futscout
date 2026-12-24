import 'server-only'
import { cache } from 'react'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '../app/generated/prisma/client'
import { concurrentCatalogueReads } from '../lib/concurrentCatalogueReads'
import { projectRealStatistics, type RealStatisticRow, type RealStatisticView } from '../lib/realStatistics'
import { verifyRealStatisticEvidence } from '../lib/realStatisticDigest.server'
import { REAL_STAT_METRICS } from '../lib/realStatisticComparison'
import { cachedRealStatistics, mergeRealStatisticObservations } from '../lib/realStatisticCache'
import {statisticProjectionCache} from '../lib/statisticProjectionCache'

type SourcePlayer={id:string;apiFootballId?:number|null;dateOfBirth?:Date|null;realLifeStats:RealStatisticRow[]}
const rosterReads=concurrentCatalogueReads<string,{players:unknown[];fetchedAt:Date}[]>(64)
const projectedStatistics=statisticProjectionCache<RealStatisticView[]>()
/** Filter before transport: never download other players' roster payloads. No TTL
 * result cache: a completed request cannot hide a provider refresh or rollback. */
async function readRosterEntries(pairs:{apiTeamId:number;season:number}[],ids:number[]) {
  const teams=[...pairs].sort((a,b)=>a.apiTeamId-b.apiTeamId||a.season-b.season)
  const players=[...new Set(ids)].sort((a,b)=>a-b).map(String)
  return rosterReads(JSON.stringify([teams,players]),()=>prisma.$queryRaw<{players:unknown[];fetchedAt:Date}[]>(Prisma.sql`
    SELECT c."fetchedAt", jsonb_agg(entry.value) AS players
    FROM "ApiFootballTeamRosterCache" c
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.players)='array' THEN c.players ELSE '[]'::jsonb END) entry(value)
    WHERE (${Prisma.join(teams.map(pair=>Prisma.sql`(c."apiTeamId"=${pair.apiTeamId} AND c.season=${pair.season})`),' OR ')})
      AND entry.value->'player'->>'id'=ANY(${players}::text[])
    GROUP BY c.id,c."fetchedAt"`))
}
/** No network access. Cache reads use the existing team/season unique index and are bounded. */
export async function projectPlayerRealStatistics(players:readonly SourcePlayer[]):Promise<Map<string,RealStatisticView[]>> {
  if(players.length>24)throw Error('REAL_STATISTIC_BATCH_LIMIT')
  const pairs=new Map<string,{apiTeamId:number;season:number}>()
  for(const player of players)if(player.apiFootballId&&player.dateOfBirth)for(const row of player.realLifeStats??[])if(row.apiTeamId!=null)pairs.set(row.apiTeamId+':'+row.season,{apiTeamId:row.apiTeamId,season:row.season})
  let caches:{players:unknown;fetchedAt:Date}[]=[]
  if(pairs.size&&pairs.size<=128)try{caches=await readRosterEntries([...pairs.values()],players.flatMap(p=>p.apiFootballId&&p.dateOfBirth?[p.apiFootballId]:[]))}catch{console.warn('REAL_STATISTIC_CACHE_READ_UNAVAILABLE')}
  return new Map(players.map(player=>{
    // A batch can include unrelated players. Their data must not invalidate
    // this identity's precomputed view or enter its content key.
    const sources=caches.flatMap(source=>{
      if(!Array.isArray(source.players)||!player.apiFootballId)return []
      const matches=source.players.filter(entry=>entry&&typeof entry==='object'&&'player'in entry&&
        entry.player&&typeof entry.player==='object'&&'id'in entry.player&&entry.player.id===player.apiFootballId)
      return matches.length?[{fetchedAt:source.fetchedAt,players:matches.map(entry=>({entry,
        digest:createHash('sha256').update(JSON.stringify(entry)).digest('hex')}))}]:[]
    })
    const value=projectedStatistics({id:player.id,apiFootballId:player.apiFootballId??null,
      birth:player.dateOfBirth?.toISOString()??null,rows:player.realLifeStats??[],
      sources:sources.map(source=>({fetchedAt:source.fetchedAt,digests:source.players.map(row=>row.digest)}))},()=>{
    const base=projectRealStatistics((player.realLifeStats??[]).map(row=>({...row,evidenceVerified:verifyRealStatisticEvidence(row)})))
    const observations:RealStatisticView[]=[]
    if(player.apiFootballId&&player.dateOfBirth){const expected={apiId:player.apiFootballId,birthDate:player.dateOfBirth.toISOString().slice(0,10)}
      for(const source of sources){for(const stored of source.players){const entry=stored.entry;if(!entry||typeof entry!=='object'||Array.isArray(entry)||!('player' in entry))continue
        const identity=entry.player;if(!identity||typeof identity!=='object'||Array.isArray(identity)||!('id' in identity)||identity.id!==player.apiFootballId)continue
        const digest=stored.digest
        observations.push(...cachedRealStatistics(entry,expected,source.fetchedAt.toISOString(),digest).filter(candidate=>{
          const previous=player.realLifeStats?.find(row=>row.season===candidate.season&&row.apiTeamId===candidate.apiTeamId&&row.apiLeagueId===candidate.apiLeagueId)
          if(!previous||verifyRealStatisticEvidence(previous))return true
          const raw=previous as unknown as Record<string,unknown>
          return REAL_STAT_METRICS.every(([key])=>raw[key]==null||candidate[key]==null||raw[key]===candidate[key])
        }))
      }}
    }
    return mergeRealStatisticObservations(base,observations)
    })
    return [player.id,value]
  }))
}
/** Shared indexed reader for comparisons, club/league/statistical views and future Scout IA. */
export const readPlayerRealStatistics=cache(async(ids:readonly string[])=>{
  const unique=[...new Set(ids)];if(unique.length>24)throw Error('REAL_STATISTIC_BATCH_LIMIT')
  if(!unique.length)return new Map<string,RealStatisticView[]>()
  const players=await prisma.player.findMany({where:{id:{in:unique},eaImportVisibility:'PUBLIC'},select:{id:true,apiFootballId:true,dateOfBirth:true,realLifeStats:{orderBy:[{season:'desc'},{id:'asc'}]}}})
  return projectPlayerRealStatistics(players)
})
