import type {PoolClient} from 'pg'
import type {CompetitionBundle} from '../lib/clubCompetitionPublication'
import {prepareTrophyPublication} from '../lib/clubTrophyPublication'
import {currentTrophyMembers,publishClubTrophies,rollbackClubTrophies} from './clubTrophyPublication'
import {trophiesFromCupSeason} from '../lib/clubTrophyCup'
import type {ClubSeasonPlan} from '../lib/clubRealSeason'

/** Runs inside the existing admitted competition transaction, after its current pointer changes. */
export async function syncClubTrophiesAfterCompetition(db:PoolClient,bundle:CompetitionBundle,publicIds:readonly string[]){
  if(bundle.plan.finality!=='VERIFIED_FINAL_V1')return null
  // A partial Real publication must not hide verified aliases in another Game league/namespace.
  const teams=[...new Set((bundle.standings as {league:{standings:{team:{id:number}}[][]}}).league.standings.flat().map(r=>r.team.id))]
  const scope=[...publicIds],members=await currentTrophyMembers(db,scope,teams)
  const next=prepareTrophyPublication({kind:'COMPETITION',bundle},members,true)
  const {rows:[head]}=await db.query('SELECT publication_id,revision FROM futscout_honours.current WHERE edition_key=$1 FOR UPDATE',[next.plan.editionKey])
  if(head?.publication_id==='ctp-'+next.plan.contentHash)return {id:head.publication_id,status:'ALREADY_CURRENT',revision:head.revision}
  return publishClubTrophies(db,next,head?.publication_id??null,head?.revision??0,scope)
}

/** Revert derived honours only when they still belong to this exact source publication. */
export async function revertClubTrophiesForSource(db:PoolClient,publicationId:string){
  const {rows}=await db.query(`SELECT c.edition_key,c.publication_id,c.revision FROM futscout_honours.current c
    JOIN futscout_honours.publication p ON p.id=c.publication_id
    WHERE (p.source_evidence->>'kind'='COMPETITION'
      AND 'cp-'||(p.source_evidence->'bundle'->'plan'->>'contentHash')=$1)
      OR (p.source_evidence->>'kind'='SEASON' AND 'crsp-'||(p.source_evidence->'plan'->>'contentHash')=$1)
    FOR UPDATE OF c`,[publicationId])
  const receipts=[]
  for(const row of rows)receipts.push(await rollbackClubTrophies(db,row.edition_key,row.publication_id,row.revision))
  return receipts
}

export async function syncClubTrophiesAfterSeason(db:PoolClient,plan:ClubSeasonPlan,publicIds:readonly string[]){
  const receipts=[]
  for(const snapshot of plan.snapshots){
    if(!snapshot.payload.fixtures.some(raw=>{const f=raw as {league?:{round?:string};fixture?:{status?:{short?:string}}};return f.league?.round==='Final'&&['FT','AET','PEN'].includes(f.fixture?.status?.short??'')}))continue
    const decision=trophiesFromCupSeason(plan,snapshot.id)
    if(decision.state!=='CONFIRMED')continue
    const teams=new Set(decision.records.map(r=>{if(r.teamId===null)throw Error('TROPHY_AUTOMATION_PROVIDER_ID_REQUIRED');return r.teamId}))
    const members=await currentTrophyMembers(db,publicIds,[...teams])
    if(!members.length)continue
    const bundle=prepareTrophyPublication({kind:'SEASON',plan,snapshotId:snapshot.id},members)
    const {rows:[head]}=await db.query('SELECT publication_id,revision FROM futscout_honours.current WHERE edition_key=$1 FOR UPDATE',[bundle.plan.editionKey])
    if(head?.publication_id==='ctp-'+bundle.plan.contentHash)continue
    receipts.push(await publishClubTrophies(db,bundle,head?.publication_id??null,head?.revision??0,publicIds))
  }
  return receipts
}
