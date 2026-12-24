import {createHash} from 'node:crypto'
import reviewed from './data/clubTrophyOfficialEvidence.json'
import {trophyRecord, type TrophyDecision, type TrophyCategory} from './clubTrophies'

export type OfficialTrophySource={kind:'OFFICIAL';reviewId:string;raw:string;fetchedAt:string}

/** Exact reviewed primary-source capture, not an endpoint for accepting arbitrary trophy claims. */
export function officialTrophyDecision(source:OfficialTrophySource):TrophyDecision {
  const proof=reviewed.cases.find(r=>r.id===source.reviewId)
  if(!proof||reviewed.version!==1||reviewed.kind!=='REVIEWED_OFFICIAL_CLUB_TROPHIES'||
    createHash('sha256').update(source.raw).digest('hex')!==proof.source.sha256||
    source.fetchedAt!==proof.source.fetchedAt||Date.parse(source.fetchedAt)<=Date.parse(proof.finalDate))throw Error('TROPHY_OFFICIAL_EVIDENCE_CHANGED')
  if(proof.homeGoals<=proof.awayGoals||proof.format!=='SINGLE_FINAL')throw Error('TROPHY_OFFICIAL_RESULT_UNPROVED')
  const evidence=[{provider:proof.provider,source:proof.source.url,hash:proof.source.sha256,fetchedAt:proof.source.fetchedAt}]
  const records=([[proof.winnerTeamId,proof.winnerName,'CHAMPION'],[proof.runnerTeamId,proof.runnerName,'RUNNER_UP']]as const).map(([teamId,teamName,result])=>
    trophyRecord({teamId,teamName,result,competitionKey:proof.competitionKey,competitionName:proof.competitionName,category:proof.category as TrophyCategory,titleKind:'CUP',season:proof.season,edition:proof.edition,phase:proof.phase,collectedAt:source.fetchedAt,evidence,decision:{rule:'REVIEWED_OFFICIAL_FINAL_V1',fixtures:proof.officialFixtureId?[Number(proof.officialFixtureId)]:[]}}))
  return {state:'CONFIRMED',competitionKey:proof.competitionKey,season:proof.season,records,reasons:[]}
}

export function officialTrophyBindings(reviewId:string){
  return reviewed.cases.find(r=>r.id===reviewId)?.clubBindings??[]
}

export const reviewedTrophyFormat=(id:string)=>reviewed.formats.find(r=>r.id===id)??null
