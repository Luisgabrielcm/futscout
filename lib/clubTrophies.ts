import {competitionHash} from './clubCompetitionIntegrity'
import {validateCompetitionBundle, type CompetitionBundle} from './clubCompetitionPublication'
import {competitionEditionLabel} from './clubHistoricalCompetition'
import reviewedOfficial from './data/clubTrophyOfficialEvidence.json'

export type TrophyCategory = 'DOMESTIC' | 'CONTINENTAL'
export type TrophyResult = 'CHAMPION' | 'RUNNER_UP'
export type TrophyEvidence = {provider:string; source:string; hash:string; fetchedAt:string; publicationId?:string}
export type TrophyRecord = {
  version:1; id:string; achievementKey:string; teamId:number; teamName:string;
  competitionKey:string; competitionName:string; category:TrophyCategory; titleKind:'LEAGUE'|'CUP'|'LEAGUE_PLAYOFF';
  season:number; edition:string; phase:string; result:TrophyResult;
  collectedAt:string; evidence:TrophyEvidence[]; decision:{rule:string; fixtures:number[]; tableHash?:string};
}
export type TrophyDecision = {state:'CONFIRMED'|'UNPROVED'; competitionKey:string; season:number; records:TrophyRecord[]; reasons:string[]}
type Match = {
  fixture:{id:number;date:string;status:{short:string}}; league:{id:number;season:number;round:string};
  teams:{home:{id:number;name:string;winner?:boolean|null};away:{id:number;name:string;winner?:boolean|null}};
  goals:{home:number|null;away:number|null}; score?:{penalty?:{home:number|null;away:number|null}}
}
type Row={rank:number;team:{id:number;name:string};points:number}
const validNumber=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0

/** Match goals include extra time. Shootout goals determine a winner, never table points. */
export function decisiveFinal(matches:readonly Match[]):{winner:number;runnerUp:number}|null {
  if(matches.length<1||matches.length>2||new Set(matches.map(m=>m.fixture.id)).size!==matches.length)return null
  const ordered=[...matches].sort((a,b)=>Date.parse(a.fixture.date)-Date.parse(b.fixture.date))
  const ids=[ordered[0].teams.home.id,ordered[0].teams.away.id]
  if(ids[0]===ids[1]||ids.some(id=>!Number.isSafeInteger(id)||id<1)||ordered.some(m=>
    !['FT','AET','PEN'].includes(m.fixture.status.short)||!validNumber(m.goals.home)||!validNumber(m.goals.away)||
    !ids.includes(m.teams.home.id)||!ids.includes(m.teams.away.id)||m.teams.home.id===m.teams.away.id||
    !Number.isFinite(Date.parse(m.fixture.date))))return null
  if(ordered.length===2&&(ordered[0].teams.home.id!==ordered[1].teams.away.id||ordered[0].teams.away.id!==ordered[1].teams.home.id))return null
  const sum=new Map(ids.map(id=>[id,0]))
  for(const m of ordered){sum.set(m.teams.home.id,sum.get(m.teams.home.id)!+m.goals.home!);sum.set(m.teams.away.id,sum.get(m.teams.away.id)!+m.goals.away!)}
  const last=ordered.at(-1)!
  let winner:number
  if(sum.get(ids[0])!==sum.get(ids[1])){
    if(last.fixture.status.short==='PEN')return null
    winner=sum.get(ids[0])!>sum.get(ids[1])!?ids[0]:ids[1]
  }else{
    const penalties=last.score?.penalty
    if(last.fixture.status.short!=='PEN'||!validNumber(penalties?.home)||!validNumber(penalties?.away)||penalties.home===penalties.away)return null
    winner=penalties.home>penalties.away?last.teams.home.id:last.teams.away.id
  }
  // In a two-legged tie, the last game's winner need not win the aggregate.
  if(ordered.length===1){const winning=last.teams.home.id===winner?last.teams.home:last.teams.away,losing=last.teams.home.id===winner?last.teams.away:last.teams.home
    if(winning.winner===false||losing.winner===true)return null}
  return {winner,runnerUp:ids.find(id=>id!==winner)!}
}

export function trophyRecord(input:Omit<TrophyRecord,'version'|'id'|'achievementKey'>):TrophyRecord {
  if(!input.evidence.length||input.evidence.some(e=>!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isFinite(Date.parse(e.fetchedAt)))||
    !Number.isSafeInteger(input.teamId)||input.teamId<1||!Number.isFinite(Date.parse(input.collectedAt)))throw Error('TROPHY_EVIDENCE_INVALID')
  const achievementKey=competitionHash([input.competitionKey,input.season,input.phase,input.titleKind,input.teamId,input.result])
  const base={version:1 as const,...input,achievementKey}
  return {...base,id:'ctr-'+competitionHash(base)}
}

/** A verified final table is not, by itself, a championship format declaration. */
export function trophiesFromCompetition(bundle:CompetitionBundle):TrophyDecision {
  validateCompetitionBundle(bundle)
  const p=bundle.plan,key='api-football-'+p.providerLeagueId,records:TrophyRecord[]=[],reasons:string[]=[]
  const result=()=>({state:records.length?'CONFIRMED':'UNPROVED',competitionKey:key,season:p.season,records,reasons} as TrophyDecision)
  if(p.finality!=='VERIFIED_FINAL_V1'){reasons.push('EDITION_NOT_PROVEN_FINAL');return result()}
  const matches=(bundle.sourceEvidence.fixtures as {response:Match[]}).response
  if(matches.some(m=>m.league.id!==p.providerLeagueId||m.league.season!==p.season||Date.parse(m.fixture.date)>=Date.parse(p.fetchedAt)))throw Error('TROPHY_MATCH_CONTEXT_CHANGED')
  const league=(bundle.standings as {league:{name:string;standings:Row[][]}}).league
  const edition=competitionEditionLabel(p),evidence:TrophyEvidence[]=[{provider:p.standingsAuthority?'DIMAYOR_AND_API_FOOTBALL':'API_FOOTBALL',source:'published-competition-snapshot',hash:p.sourceHash,fetchedAt:p.fetchedAt,publicationId:'cp-'+p.contentHash}]
  const emit=(winner:number,runnerUp:number,phase:string,name:string,rule:string,fixtureIds:number[],tableHash?:string,titleKind:TrophyRecord['titleKind']='LEAGUE')=>{
    for(const [teamId,outcome]of [[winner,'CHAMPION'],[runnerUp,'RUNNER_UP']]as const){
      const team=league.standings.flat().find(r=>r.team.id===teamId)?.team??matches.flatMap(m=>[m.teams.home,m.teams.away]).find(t=>t.id===teamId)
      if(!team)throw Error('TROPHY_TEAM_NOT_IN_SOURCE')
      records.push(trophyRecord({teamId,teamName:team.name,competitionKey:key,competitionName:name,category:'DOMESTIC',titleKind,season:p.season,edition,phase,result:outcome,collectedAt:p.fetchedAt,evidence,decision:{rule,fixtures:fixtureIds,...(tableHash?{tableHash}:{})}}))
    }
  }
  const table=(rows:Row[]|undefined,phase:string)=>{
    if(!rows||rows.filter(r=>r.rank===1).length!==1||rows.filter(r=>r.rank===2).length!==1){reasons.push('UNIQUE_FINAL_RANKING_NOT_PROVED');return}
    if(rows.find(r=>r.rank===1)!.points<=rows.find(r=>r.rank===2)!.points){reasons.push('EXPLICIT_CHAMPIONSHIP_TIEBREAK_EVIDENCE_REQUIRED');return}
    emit(rows.find(r=>r.rank===1)!.team.id,rows.find(r=>r.rank===2)!.team.id,phase,league.name,'FINAL_CHAMPIONSHIP_TABLE_V1',[],competitionHash(rows))
  }
  // These edition-specific finality validators already reconcile every relevant result and sanctions.
  if(p.season===2026&&[71,103,113,140,169,357].includes(p.providerLeagueId)){
    if(league.standings.length!==1)throw Error('TROPHY_CHAMPIONSHIP_GROUP_CHANGED')
    table(league.standings[0],'CHAMPIONSHIP')
  }else if(p.season===2026&&[244,292].includes(p.providerLeagueId)){
    const label=p.providerLeagueId===244?'Champion Group':'K-League: Championship Group'
    table(league.standings.find(g=>g.every(r=>(r as Row&{group:string}).group===label)),'CHAMPIONSHIP')
  }else if(p.season===2026&&[128,239,253].includes(p.providerLeagueId)){
    const phases=p.providerLeagueId===253?['Final']:['Apertura - Final','Clausura - Final']
    for(const phase of phases){const finals=matches.filter(m=>m.league.round===phase),expected=p.providerLeagueId===239?2:1
      if(finals.length!==expected){reasons.push('DECISIVE_FINAL_SET_UNPROVED:'+phase);continue}
      const winner=decisiveFinal(finals)
      if(!winner){reasons.push('DECISIVE_RESULT_UNPROVED:'+phase);continue}
      const phaseKey=phase==='Final'?'MLS_CUP':phase.startsWith('Apertura')?'APERTURA':p.providerLeagueId===239?'FINALIZACION':'CLAUSURA'
      emit(winner.winner,winner.runnerUp,phaseKey,p.providerLeagueId===253?'MLS Cup':league.name+' · '+(phaseKey==='FINALIZACION'?'Finalización':phaseKey==='APERTURA'?'Apertura':'Clausura'),'DECISIVE_FINAL_V1',finals.map(f=>f.fixture.id),undefined,p.providerLeagueId===253?'LEAGUE_PLAYOFF':'LEAGUE')
    }
    if(p.providerLeagueId===128){
      // The LPF explicitly declares an annual league title for this exact edition.
      const rule=reviewedOfficial.formats.find(r=>r.id==='afa-2026-format'),annual=league.standings.find(g=>g.every(r=>(r as Row&{group:string}).group==='Tabla Anual'))
      if(rule&&annual){const prior=records.length;table(annual,'ANNUAL_LEAGUE');for(const record of records.splice(prior)){
        const {version:_v,id:_i,achievementKey:_k,...facts}=record;void _v;void _i;void _k
        records.push(trophyRecord({...facts,competitionName:league.name+' · Campeón de Liga',evidence:[...facts.evidence,{provider:'AFA_LPF',source:rule.source,hash:rule.sha256,fetchedAt:rule.fetchedAt}],decision:{...facts.decision,rule:'AFA_2026_EXPLICIT_ANNUAL_LEAGUE_TITLE'}}))
      }}
    }
    // Conference leaders are never silently converted into playoff champions.
  }else reasons.push('CHAMPIONSHIP_FORMAT_OR_WINNER_IDENTITY_NOT_REVIEWED')
  return result()
}

/** Same achievement from two providers is one title. Conflicting winners are held, never added. */
export function deduplicateTrophies(records:readonly TrophyRecord[]):TrophyRecord[] {
  const result=new Map<string,TrophyRecord>(),winners=new Map<string,number>()
  for(const record of records){const {id,...body}=record
    if(id!=='ctr-'+competitionHash(body))throw Error('TROPHY_RECORD_DIGEST_CHANGED')
    const key=[record.competitionKey,record.season,record.phase,record.titleKind,record.result].join(':')
    if(winners.has(key)&&winners.get(key)!==record.teamId)throw Error('TROPHY_WINNER_CONFLICT')
    winners.set(key,record.teamId)
    const previous=result.get(record.achievementKey)
    if(!previous){result.set(record.achievementKey,record);continue}
    const evidence=[...new Map([...previous.evidence,...record.evidence].map(e=>[competitionHash(e),e])).values()].sort((a,b)=>competitionHash(a).localeCompare(competitionHash(b)))
    const {version:_version,id:_id,achievementKey:_key,...facts}=previous
    void _version;void _id;void _key
    result.set(record.achievementKey,trophyRecord({...facts,evidence}))
  }
  return [...result.values()].sort((a,b)=>b.season-a.season||a.achievementKey.localeCompare(b.achievementKey))
}
