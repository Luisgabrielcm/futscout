import {validateCompetitionBundle,type CompetitionBundle} from './clubCompetitionPublication'
type Standing={group:string;team:{id:number};points:number;goalsDiff:number;all:{played:number;win:number;draw:number;lose:number;goals:{for:number;against:number}}}
type Match={fixture:{status:{short:string}};league:{round:string};teams:{home:{id:number};away:{id:number}};goals:{home:number|null;away:number|null}}

/** Compare results by the documented edition phase; never rewrite source points or standings order. */
export function validateCompetitionSourceTotals(bundle:CompetitionBundle) {
  validateCompetitionBundle(bundle)
  if(bundle.plan.finality==='VERIFIED_FINAL_V1') return true // Re-proved by the edition-specific finality validator above.
  const groups=(bundle.standings as {league:{standings:Standing[][]}}).league.standings
  const matches=(bundle.sourceEvidence.fixtures as {response:Match[]}).response
  const mexico=bundle.plan.providerLeagueId===262 && bundle.plan.season===2026
  if(mexico ? groups.length!==2 || groups[0][0]?.group!=='Liga MX: Apertura' || groups[1][0]?.group!=='Liga MX: Clausura' : groups.length!==1)
    throw Error('CLUB_FORMAT_REVIEW_REQUIRED')
  for(const [index,rows] of groups.entries()) {
    const regular=mexico ? new RegExp(`^${index===0?'Apertura':'Clausura'} - \\d+$`) : null
    const done=matches.filter(match=>['FT','AET','PEN'].includes(match.fixture.status.short) && (!regular || regular.test(match.league.round)))
    for(const row of rows) {
      let win=0,draw=0,lose=0,gf=0,ga=0
      for(const match of done.filter(match=>match.teams.home.id===row.team.id || match.teams.away.id===row.team.id)) {
        const home=match.teams.home.id===row.team.id,goals=home?match.goals.home:match.goals.away,against=home?match.goals.away:match.goals.home
        if(!Number.isInteger(goals)||!Number.isInteger(against)||goals===null||against===null||goals<0||against<0) throw Error('CLUB_TABLE_FIXTURE_TOTALS_CHANGED')
        gf+=goals;ga+=against;if(goals>against)win++;else if(goals<against)lose++;else draw++
      }
      if(row.all.played!==win+draw+lose||row.all.win!==win||row.all.draw!==draw||row.all.lose!==lose||
        row.all.goals.for!==gf||row.all.goals.against!==ga||row.goalsDiff!==gf-ga||!Number.isInteger(row.points)) throw Error('CLUB_TABLE_FIXTURE_TOTALS_CHANGED')
    }
  }
  return true
}
