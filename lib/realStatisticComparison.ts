import type { PublicSeasonStatistic } from "./publicSeasonStatistics"
export const REAL_STAT_METRICS = [
  ['substituteIn','Entradas como reserva','Substitute appearances','general',false,null],['substituteOut','Substituições sofridas','Substituted off','general',false,null],['benchAppearances','No banco','On the bench','general',false,null],
  ['appearances','Partidas','Appearances','general',false,null],['lineups','Titularidades','Starts','general',false,null],['minutes','Minutos','Minutes','general',false,null],['rating','Nota média','Average rating','general',false,'higher'],
  ['goals','Gols','Goals','attack',true,'higher'],['assists','Assistências','Assists','attack',true,'higher'],['shots','Finalizações','Shots','attack',true,'higher'],['shotsOnTarget','Finalizações no alvo','Shots on target','attack',true,'higher'],
  ['passes','Passes','Passes','passing',true,'higher'],['keyPasses','Passes decisivos','Key passes','passing',true,'higher'],
  ['tackles','Desarmes','Tackles','defence',true,'higher'],['interceptions','Interceptações','Interceptions','defence',true,'higher'],['blocks','Bloqueios','Blocks','defence',true,'higher'],
  ['duels','Duelos','Duels','duels',true,'higher'],['duelsWon','Duelos ganhos','Duels won','duels',true,'higher'],['dribbles','Dribles tentados','Dribble attempts','dribbling',true,'higher'],['dribblesSuccess','Dribles certos','Successful dribbles','dribbling',true,'higher'],
  ['dribbledPast','Vezes driblado','Dribbled past','defence',true,'lower'],['penaltiesWon','Pênaltis sofridos','Penalties won','attack',true,'higher'],['penaltiesCommitted','Pênaltis cometidos','Penalties committed','discipline',true,'lower'],
  ['foulsDrawn','Faltas sofridas','Fouls drawn','discipline',true,'higher'],['foulsCommitted','Faltas cometidas','Fouls committed','discipline',true,'lower'],['yellowCards','Cartões amarelos','Yellow cards','discipline',true,'lower'],['yellowRedCards','Segundo amarelo','Second yellow','discipline',true,'lower'],['redCards','Cartões vermelhos','Red cards','discipline',true,'lower'],
  ['penaltiesScored','Pênaltis convertidos','Penalties scored','attack',true,'higher'],['penaltiesMissed','Pênaltis perdidos','Penalties missed','attack',true,'lower'],
  ['saves','Defesas','Saves','goalkeeping',true,'higher'],['goalsConceded','Gols sofridos','Goals conceded','goalkeeping',true,'lower'],['penaltiesSaved','Pênaltis defendidos','Penalties saved','goalkeeping',true,'higher'],
] as const
export type RealStatMetric = typeof REAL_STAT_METRICS[number][0]
export const REAL_STAT_GROUPS = [['general','Geral','General'],['attack','Ataque','Attack'],['passing','Passes','Passing'],['defence','Defesa','Defending'],['duels','Duelos','Duels'],['dribbling','Dribles','Dribbling'],['discipline','Disciplina','Discipline'],['goalkeeping','Goleiros','Goalkeeping']] as const

export function realMetricValue(row:PublicSeasonStatistic|undefined,key:RealStatMetric,mode:'total'|'per90') {
  const value=row?.[key]
  if(typeof value!=='number'||!Number.isFinite(value)||value<0)return null
  if(key==='rating')return value<=10&&row?.appearances!==0&&(value>0||(row?.appearances??0)>0)?value:null
  const scalable=REAL_STAT_METRICS.find(metric=>metric[0]===key)?.[4]
  if(mode==='per90'&&scalable)return typeof row?.minutes==='number'&&row.minutes>0?value*90/row.minutes:null
  return value
}
export function realMetricWinner(values:readonly (number|null)[],direction:'higher'|'lower'|null) {
  const [a,b]=values
  if(!direction||a==null||b==null||a===b)return null
  return direction==='higher'?(a>b?0:1):(a<b?0:1)
}
/** Separate transfer stints. Equal copies collapse; overlapping/conflicting snapshots never sum. */
export function realStatisticScopes(rows:readonly PublicSeasonStatistic[]) {
  const groups=new Map<string,PublicSeasonStatistic[]>()
  for(const row of rows){const key=row.apiLeagueId!=null&&row.apiTeamId!=null?[row.season,row.apiLeagueId,row.apiTeamId].join(':'):'unknown:'+row.id;const g=groups.get(key)??[];g.push(row);groups.set(key,g)}
  return [...groups.values()].map(group=>{
    const signature=(row:PublicSeasonStatistic)=>JSON.stringify(REAL_STAT_METRICS.map(([key])=>row[key]??null))
    const unique=[...new Map(group.map(row=>[signature(row),row])).values()]
    if(unique.length===1)return unique[0]
    const dated=unique.map(row=>({row,time:row.observedAt?Date.parse(row.observedAt):NaN})).sort((a,b)=>b.time-a.time)
    if(dated.every(r=>Number.isFinite(r.time))&&dated[0].time>dated[1].time)return dated[0].row
    return {...group[0],aggregationKey:undefined,...Object.fromEntries(REAL_STAT_METRICS.map(([key])=>[key,null]))} as PublicSeasonStatistic
  }).sort((a,b)=>(b.minutes??-1)-(a.minutes??-1)||a.competitionName.localeCompare(b.competitionName)||a.id.localeCompare(b.id))
}

/** Provider team/league/season scopes are disjoint only within the same verified collection.
 * No mean rating is synthesized: the number of rated matches is not supplied. */
export function realStatisticChoices(rows:readonly PublicSeasonStatistic[]) {
 const scopes=realStatisticScopes(rows),groups=new Map<string,PublicSeasonStatistic[]>()
 for(const row of scopes)if(row.apiLeagueId!=null&&row.apiTeamId!=null){const key=row.season+':'+row.apiLeagueId;const group=groups.get(key)??[];group.push(row);groups.set(key,group)}
 const combined:PublicSeasonStatistic[]=[]
 for(const group of groups.values()){const first=group[0];if(group.length<2||!first.aggregationKey||group.some(row=>row.aggregationKey!==first.aggregationKey)||new Set(group.map(row=>row.apiTeamId)).size!==group.length)continue
  const totals=Object.fromEntries(REAL_STAT_METRICS.map(([key])=>[key,key==='rating'||group.some(row=>typeof row[key]!=='number')?null:group.reduce((sum,row)=>sum+Number(row[key]),0)]))
  combined.push({...first,...totals,id:'competition-total:'+first.aggregationKey+':'+first.apiLeagueId,apiTeamId:null,teamName:[...new Set(group.map(row=>row.teamName))].join(' · '),scopeKind:'COMPETITION_TOTAL'} as PublicSeasonStatistic)
 }
 return [...combined,...scopes]
}
