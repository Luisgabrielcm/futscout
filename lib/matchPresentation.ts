import type {FixtureRow} from './clubCompetitionSnapshot'

/** PEN without an explicit shootout result must never become a guessed draw/win. */
export function matchOutcome(match:FixtureRow,teamId:number|null):'win'|'draw'|'loss'|null {
  if (!teamId || ![match.homeId,match.awayId].includes(teamId) ||
      !['FT','AET','PEN','AWD','WO'].includes(match.status) || match.homeGoals===null || match.awayGoals===null) return null
  const home = match.status==='PEN'?match.penaltyHome:match.homeGoals
  const away = match.status==='PEN'?match.penaltyAway:match.awayGoals
  if (home==null || away==null || (match.status==='PEN' && home===away)) return null
  if(home===away)return 'draw'
  return (teamId===match.homeId?home>away:away>home)?'win':'loss'
}

export function fixtureStatus(status:string,locale:'pt'|'en') {
  const labels:Record<string,[string,string]>={NS:['Agendada','Scheduled'],TBD:['A confirmar','To be confirmed'],PST:['Adiada','Postponed'],CANC:['Cancelada','Cancelled'],ABD:['Abandonada','Abandoned'],AET:['Após prorrogação','After extra time'],PEN:['Pênaltis','Penalties'],AWD:['Resultado administrativo','Awarded result'],WO:['W.O.','Walkover']}
  return labels[status]?.[locale==='pt'?0:1]??null
}
