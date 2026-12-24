import { REAL_STAT_METRICS } from "./realStatisticComparison"
import type { RealStatisticView } from "./realStatistics"
const record=(value:unknown):Record<string,unknown>|null=>value!=null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null
/** Cache contents are source observations, not proof of a current club or a complete season. */
export function cachedRealStatistics(entry:unknown,expected:{apiId:number;birthDate:string},observedAt:string,digest:string):RealStatisticView[] {
  const body=record(entry),player=record(body?.player),birth=record(player?.birth),time=Date.parse(observedAt)
  if(player?.id!==expected.apiId||birth?.date!==expected.birthDate||!/^\d{4}-\d{2}-\d{2}$/.test(expected.birthDate)||!Number.isFinite(time)||!/^[a-f0-9]{64}$/.test(digest)||!Array.isArray(body?.statistics))return []
  return body.statistics.flatMap(value=>{
    const stat=record(value),league=record(stat?.league),team=record(stat?.team),games=record(stat?.games)
    if(!stat||!league||!team||!games||count(league.id)==null||Number(league.id)<=0||count(team.id)==null||Number(team.id)<=0||!Number.isInteger(league.season)||Number(league.season)<1900||Number(league.season)>2100||typeof league.name!=='string'||typeof team.name!=='string')return []
    if(games.appearances!=null&&games.appearences!=null&&games.appearances!==games.appearences)return []
    const section=(name:string)=>record(stat[name])??{},goals=section('goals'),shots=section('shots'),passes=section('passes'),tackles=section('tackles'),duels=section('duels'),dribbles=section('dribbles'),fouls=section('fouls'),cards=section('cards'),penalty=section('penalty'),substitutes=section('substitutes'),keeper=games.position==='Goalkeeper'
    const appearances=count(games.appearences??games.appearances),rawRating=games.rating
    const rating=typeof rawRating==='number'?rawRating:typeof rawRating==='string'&&/^\d+(\.\d+)?$/.test(rawRating)?Number(rawRating):null
    return [{id:`afcache:${expected.apiId}:${league.season}:${team.id}:${league.id}:${digest.slice(0,20)}`,season:Number(league.season),apiTeamId:Number(team.id),apiLeagueId:Number(league.id),teamName:team.name,competitionName:league.name,position:typeof games.position==='string'?games.position:null,
      appearances,minutes:count(games.minutes),lineups:count(games.lineups),rating:rating!=null&&Number.isFinite(rating)&&rating>=0&&rating<=10&&(appearances!==0&&(rating>0||(appearances??0)>0))?rating:null,
      goals:count(goals.total),assists:count(goals.assists),shots:count(shots.total),shotsOnTarget:count(shots.on),passes:count(passes.total),keyPasses:count(passes.key),tackles:count(tackles.total),interceptions:count(tackles.interceptions),blocks:count(tackles.blocks),duels:count(duels.total),duelsWon:count(duels.won),dribbles:count(dribbles.attempts),dribblesSuccess:count(dribbles.success),foulsDrawn:count(fouls.drawn),foulsCommitted:count(fouls.committed),yellowCards:count(cards.yellow),redCards:count(cards.red),yellowRedCards:count(cards.yellowred),saves:keeper?count(goals.saves):null,goalsConceded:keeper?count(goals.conceded):null,penaltiesSaved:keeper?count(penalty.saved):null,penaltiesScored:count(penalty.scored),penaltiesMissed:count(penalty.missed),substituteIn:count(substitutes.in),substituteOut:count(substitutes.out),benchAppearances:count(substitutes.bench),dribbledPast:count(dribbles.past),penaltiesWon:count(penalty.won),penaltiesCommitted:count(penalty.commited??penalty.committed),source:'API-Football' as const,observedAt:new Date(time).toISOString(),coverage:'partial' as const,aggregationKey:['cache',expected.apiId,digest,new Date(time).toISOString()].join(':')}]
  })
}
export function mergeRealStatisticObservations(base:RealStatisticView[],cached:RealStatisticView[]) {
  const key=(r:RealStatisticView)=>r.apiTeamId!=null&&r.apiLeagueId!=null?[r.season,r.apiTeamId,r.apiLeagueId].join(':'):'unknown:'+r.id
  const rows=[...base]
  for(const row of cached){const index=rows.findIndex(prior=>key(prior)===key(row));if(index<0){rows.push(row);continue}const old=rows[index];const legacyAgrees=['appearances','minutes','goals','assists'].every(field=>old[field as keyof RealStatisticView]==null||old[field as keyof RealStatisticView]===row[field as keyof RealStatisticView]);const sameDate=old.observedAt&&Date.parse(row.observedAt!)===Date.parse(old.observedAt);const coversKnown=REAL_STAT_METRICS.every(([field])=>old[field]==null||row[field]!=null);const matching=REAL_STAT_METRICS.every(([field])=>old[field]==null||old[field]===row[field]);if(coversKnown&&(!old.observedAt&&legacyAgrees||old.observedAt&&Date.parse(row.observedAt!)>Date.parse(old.observedAt)||sameDate&&matching))rows[index]={...row,id:old.id}}
  return rows
}
