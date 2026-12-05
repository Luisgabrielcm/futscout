import type {Prisma} from '../app/generated/prisma/client'
import type {EaGameProjection} from '../lib/eaGameProjection'
import type {TrackingValue} from '../lib/eaRosterTracking'
function mergeKnown(old:Record<string,TrackingValue>,next:Record<string,TrackingValue>):Record<string,TrackingValue>{
 return Object.fromEntries([...new Set([...Object.keys(old),...Object.keys(next)])].map(k=>{
  const a=old[k],b=next[k];return[k,b==null?a:a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)?mergeKnown(a,b):b]
 }).filter(([,v])=>v!==undefined))
}
/** Version-selected Game state only; no Real reads/writes and no connection creation.
 * Readers must use selectionVersion as cache key, or remain no-store.
 */
export async function readSelectedEaGameProjection(db:Pick<Prisma.TransactionClient,'$queryRaw'>,scope:string,eaId:string,context:'GAME'|'REAL'){
 const values=await readSelectedEaGameProjections(db,scope,[eaId],context)
 return values.find(r=>r.projection.players.some(p=>p.eaId===eaId))??null
}
/** One bounded query per page/batch, not one recursive history scan per player. */
export async function readSelectedEaGameProjections(db:Pick<Prisma.TransactionClient,'$queryRaw'>,scope:string,eaIds:readonly string[],context:'GAME'|'REAL'){
 if(context==='REAL')return[]
 if(eaIds.length>100||new Set(eaIds).size!==eaIds.length||eaIds.some(id=>!/^\d+$/.test(id)))throw Error('EA_GAME_READ_BATCH_INVALID')
 if(!eaIds.length)return[]
 const rows=await db.$queryRaw<{gameState:EaGameProjection|null;version:number;historyTruncated:boolean}[]>`
 WITH RECURSIVE chain AS (
  SELECT p."id",p."payload",h."version",0 AS depth FROM "EaRosterTrackingHead" h JOIN "EaRosterTrackingPublication" p ON p."id"=h."publicationId" WHERE h."scopeKey"=${scope}
  UNION ALL
  SELECT p."id",p."payload",c."version",c.depth+1 FROM chain c JOIN "EaRosterTrackingPublication" p ON p."id"=coalesce(c."payload"->>'restoredPublicationId',c."payload"->>'parentId') WHERE p."scopeKey"=${scope} AND c.depth<2048
 ), matches AS (
 SELECT c."payload",c."version",c.depth,v.value AS state FROM chain c
 CROSS JOIN LATERAL jsonb_array_elements(coalesce(c."payload"->'gameState'->'players','[]'::jsonb)) v
 WHERE v.value->>'eaId'=ANY(${[...eaIds]}::text[])
 ), ordered AS (
 SELECT state->>'eaId' AS "eaId",depth,jsonb_build_object('schemaVersion',1,'edition',"payload"->'gameState'->>'edition','snapshotId',"payload"->'gameState'->>'snapshotId','players',jsonb_build_array(state)) AS "gameState","version" FROM matches ORDER BY state->>'eaId',depth DESC LIMIT 10001
 ), bounds AS (
 SELECT coalesce(bool_or(depth=2048 AND coalesce("payload"->>'restoredPublicationId',"payload"->>'parentId') IS NOT NULL),false) AS truncated FROM chain
 ) SELECT o."gameState",o."version",b.truncated AS "historyTruncated" FROM ordered o RIGHT JOIN bounds b ON true ORDER BY o."eaId",o.depth DESC`
 if(rows.some(r=>r.historyTruncated))throw Error('EA_GAME_HISTORY_COMPACTION_REVIEW_REQUIRED')
 if(rows.length>10000)throw Error('EA_GAME_HISTORY_COMPACTION_REVIEW_REQUIRED')
 const selected=new Map<string,{projection:EaGameProjection;selectionVersion:number}>()
 for(const r of rows){if(!r.gameState)continue;const p=r.gameState.players[0],old=selected.get(p.eaId)?.projection.players[0];selected.set(p.eaId,{projection:{...r.gameState,players:[{...p,fields:mergeKnown(old?.fields??{},p.fields)}]},selectionVersion:r.version})}
 return [...selected.values()]
}
