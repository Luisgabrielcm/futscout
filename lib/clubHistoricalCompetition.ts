import {nacionalFinalLeague} from './clubDimayorAuthority'
import { clubCompetitionEdition } from './clubCompetitionEdition'
import { clubSourceResponse } from './clubCompetitionImport'

/** One reviewed historical edition. Its namespace cannot replace the current ISL pointer. */
export const jamshedpurFinalLeague = 'real-competition-api-football-323-2025-jamshedpur'
export const jamshedpurFinalIdentity = 'api-football-323-2025-jamshedpur-final-v1'
export function competitionSourceIdentityEntity(leagueId: string) {
  return leagueId === jamshedpurFinalLeague ? 'real-competition-api-football-323' : leagueId===nacionalFinalLeague?'real-competition-api-football-239':leagueId
}
export function competitionEditionLabel(plan: {leagueId:string;providerLeagueId:number;season:number;seasonStart:string;seasonEnd:string}) {
  if (plan.leagueId === jamshedpurFinalLeague && plan.providerLeagueId === 323 && plan.season === 2025 &&
      plan.seasonStart === '2026-02-14' && plan.seasonEnd === '2026-05-17') return '2025/26'
  return clubCompetitionEdition(plan.season, plan.seasonStart, plan.seasonEnd)
}

/** The 2025/26 edition was a single round robin, not the later 2026/27 edition. */
export function proveJamshedpurLastFinal(input: {
  leagueId:string;providerLeagueId:number;season:number;seasonEnd:string;sourceCurrent:boolean;
  observedAt:Date;teams:unknown;standings:unknown;fixtures:unknown;
}) {
  if (input.leagueId !== jamshedpurFinalLeague || input.providerLeagueId !== 323 || input.season !== 2025 ||
      input.seasonEnd !== '2026-05-17' || input.sourceCurrent !== false ||
      input.observedAt.getTime() <= Date.parse('2026-05-21T14:00:00Z')) return false
  const teams = clubSourceResponse(input.teams) as {team:{id:number}}[]
  type Row = {team:{id:number};points:number;goalsDiff:number;all:{played:number;win:number;draw:number;lose:number;goals:{for:number;against:number}}}
  type Match = {fixture:{id:number;date:string;status:{short:string}};league:{id:number;season:number};teams:{home:{id:number};away:{id:number}};goals:{home:number;away:number}}
  const groups = (clubSourceResponse(input.standings)[0] as {league:{standings:Row[][]}}).league.standings
  const matches = clubSourceResponse(input.fixtures) as Match[]
  const ids = new Set(teams.map(t=>t.team.id)), pairs = new Set<string>()
  if (teams.length !== 14 || ids.size !== 14 || !ids.has(3476) || groups.length !== 1 ||
      groups[0].length !== 14 || new Set(groups[0].map(r=>r.team.id)).size !== 14 ||
      matches.length !== 91 || new Set(matches.map(m=>m.fixture.id)).size !== 91) return false
  for (const match of matches) {
    const h=match.teams.home.id,a=match.teams.away.id,pair=[h,a].sort((x,y)=>x-y).join(':')
    if (!ids.has(h)||!ids.has(a)||h===a||pairs.has(pair)||match.league.id!==323||match.league.season!==2025||
        match.fixture.status.short!=='FT'||!Number.isFinite(Date.parse(match.fixture.date))||
        Date.parse(match.fixture.date)>=input.observedAt.getTime()||
        ![match.goals.home,match.goals.away].every(n=>Number.isSafeInteger(n)&&n>=0)) return false
    pairs.add(pair)
  }
  return groups[0].every(row=>{
    if(!ids.has(row.team.id))return false
    let win=0,draw=0,lose=0,gf=0,ga=0
    for(const m of matches.filter(m=>m.teams.home.id===row.team.id||m.teams.away.id===row.team.id)){
      const home=m.teams.home.id===row.team.id,g=home?m.goals.home:m.goals.away,a=home?m.goals.away:m.goals.home
      gf+=g;ga+=a;if(g>a)win++;else if(g<a)lose++;else draw++
    }
    return row.all.played===13&&row.all.win===win&&row.all.draw===draw&&row.all.lose===lose&&
      row.all.goals.for===gf&&row.all.goals.against===ga&&row.goalsDiff===gf-ga&&row.points===3*win+draw
  })
}
