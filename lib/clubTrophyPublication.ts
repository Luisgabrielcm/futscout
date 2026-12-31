import {competitionHash} from './clubCompetitionIntegrity'
import {trophiesFromCompetition,deduplicateTrophies,type TrophyRecord,type TrophyDecision} from './clubTrophies'
import {officialTrophyDecision,type OfficialTrophySource} from './clubTrophyOfficial'
import type {CompetitionBundle} from './clubCompetitionPublication'
import {trophiesFromCupSeason} from './clubTrophyCup'
import type {ClubSeasonPlan} from './clubRealSeason'

export type TrophyMember={id:string;eaClubId:string;providerTeamId:number;identityPublicationId:string}
export type TrophySource={kind:'COMPETITION';bundle:CompetitionBundle}|{kind:'SEASON';plan:ClubSeasonPlan;snapshotId:string}|OfficialTrophySource
export type TrophyPlan={
  version:1;editionKey:string;competitionKey:string;season:number;records:TrophyRecord[];
  members:TrophyMember[];sourceHash:string;state:'CONFIRMED'|'REVIEW_REQUIRED';reasons:string[];contentHash:string
}
export type TrophyBundle={plan:TrophyPlan;source:TrophySource}
export type TrophyPacket={version:1;kind:'club-trophies';scope:{clubIds:string[];groupIds:string[]};bundle:TrophyBundle;previousPublication:string|null;previousRevision:number;reactivateRecorded?:true}

export function trophySourceDecision(source:TrophySource):TrophyDecision {
  return source.kind==='COMPETITION'?trophiesFromCompetition(source.bundle):source.kind==='SEASON'?trophiesFromCupSeason(source.plan,source.snapshotId):officialTrophyDecision(source)
}

export function prepareTrophyPublication(source:TrophySource,members:readonly TrophyMember[],allowReviewRequired=false):TrophyBundle {
  const decision=trophySourceDecision(source)
  if(decision.state!=='CONFIRMED'&&!allowReviewRequired)throw Error('TROPHY_CHAMPIONSHIP_NOT_PROVED')
  if(!members.length||new Set(members.map(m=>m.id)).size!==members.length||members.some(m=>!m.id||!m.eaClubId||!Number.isSafeInteger(m.providerTeamId)||m.providerTeamId<1||!/^cp-[a-f0-9]{64}$/.test(m.identityPublicationId)))throw Error('TROPHY_REAL_MEMBERSHIP_UNPROVED')
  const ids=new Set(members.map(m=>m.providerTeamId))
  const base={version:1 as const,editionKey:'cte-'+competitionHash([decision.competitionKey,decision.season]),competitionKey:decision.competitionKey,season:decision.season,
    records:deduplicateTrophies(decision.records.filter(r=>r.teamId!==null&&ids.has(r.teamId))),
    members:[...members].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),sourceHash:competitionHash(source),state:decision.state==='CONFIRMED'?'CONFIRMED' as const:'REVIEW_REQUIRED' as const,reasons:decision.reasons}
  return {plan:{...base,contentHash:competitionHash(base)},source}
}

export function validateTrophyBundle(bundle:TrophyBundle){
  const rebuilt=prepareTrophyPublication(bundle.source,bundle.plan.members,bundle.plan.state==='REVIEW_REQUIRED')
  if(competitionHash(rebuilt.plan)!==competitionHash(bundle.plan))throw Error('TROPHY_PLAN_CHANGED')
  return bundle
}

export type ClubTrophyProjection={version:1;club:TrophyMember;records:TrophyRecord[];reviewedEditions:{competitionKey:string;season:number}[]}
export function projectClubTrophies(plan:TrophyPlan,club:TrophyMember):ClubTrophyProjection {
  return {version:1,club,records:plan.state==='CONFIRMED'?plan.records.filter(r=>r.teamId===club.providerTeamId):[],reviewedEditions:[{competitionKey:plan.competitionKey,season:plan.season}]}
}
