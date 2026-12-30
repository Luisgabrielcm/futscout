"use client"
import {CompetitionName} from './CompetitionIdentity'
import React, { useState } from "react"
import type { Locale } from "../../lib/i18n"
import { REAL_STAT_METRICS, realStatisticScopes, realStatisticChoices } from "../../lib/realStatisticComparison"
import type { PublicSeasonStatistic } from "../../lib/publicSeasonStatistics"
import { realSeasonKey, realSeasonLabel, realSeasonOptions } from "../../lib/realCompetitionSeason"
const main=['appearances','rating','goals','assists','yellowCards','redCards','tackles','minutes'] as const
/** No sum is safe without match-level disjointness or a provider total. */
export function competitionGroups(rows:PublicSeasonStatistic[]) {
  const groups=new Map<string,PublicSeasonStatistic[]>()
  for(const row of rows){const key=row.apiLeagueId!=null?'id:'+row.apiLeagueId:'unknown:'+row.id;const group=groups.get(key)??[];group.push(row);groups.set(key,group)}
  return [...groups.values()].map(group=>{
    const distinct=realStatisticScopes(group)
    return {name:group[0].competitionName,rows:distinct,aggregate:realStatisticChoices(distinct).find(row=>row.scopeKind==='COMPETITION_TOTAL')??(distinct.length===1?distinct[0]:null)}
  })
}
export default function PlayerSeasonStatistics({locale,rows}:{locale:Locale;rows:PublicSeasonStatistic[]}) {
  const pt=locale==='pt',seasons=realSeasonOptions(rows),[selected,setSelected]=useState<string|null>(null),season=selected!=null&&seasons.some(s=>s.key===selected)?selected:seasons[0]?.key,visible=rows.filter(row=>realSeasonKey(row)===season),groups=competitionGroups(visible)
  const extra=REAL_STAT_METRICS.map(metric=>metric[0]).filter(key=>!main.some(m=>m===key)&&visible.some(row=>row[key]!=null))
  const labels=pt?{rating:'Nota média',appearances:'Partidas',goals:'Gols',assists:'Assistências',yellowCards:'Amarelos',redCards:'Vermelhos',tackles:'Desarmes',minutes:'Minutos',lineups:'Titularidades',shots:'Finalizações',shotsOnTarget:'No alvo',passes:'Passes',keyPasses:'Passes decisivos',interceptions:'Interceptações',duels:'Duelos',duelsWon:'Duelos ganhos',dribbles:'Dribles tentados',dribblesSuccess:'Dribles certos',foulsDrawn:'Faltas sofridas',foulsCommitted:'Faltas cometidas'}:{rating:'Average rating',appearances:'Appearances',goals:'Goals',assists:'Assists',yellowCards:'Yellow cards',redCards:'Red cards',tackles:'Tackles',minutes:'Minutes',lineups:'Starts',shots:'Shots',shotsOnTarget:'On target',passes:'Passes',keyPasses:'Key passes',interceptions:'Interceptions',duels:'Duels',duelsWon:'Duels won',dribbles:'Dribble attempts',dribblesSuccess:'Successful dribbles',foulsDrawn:'Fouls drawn',foulsCommitted:'Fouls committed'}
  const label=(key:typeof extra[number])=>REAL_STAT_METRICS.find(metric=>metric[0]===key)?.[pt?1:2]??key
  const value=(r:PublicSeasonStatistic|null,k:typeof main[number]|typeof extra[number])=>{const n=r?.[k];return n==null?'—':k==='rating'?n.toLocaleString(pt?'pt-BR':'en-GB',{maximumFractionDigits:2}):n}
  return <section id="statistics" className="profileSection realSeasonStatistics" data-domain="real" aria-labelledby="statistics-title">
    <div className="realSectionHeading"><h2 id="statistics-title">{pt?'Estatísticas por temporada':'Season statistics'}</h2>
    {seasons.length>0&&<label>{pt?'Temporada':'Season'} <select value={season} onChange={e=>setSelected(e.target.value)}>{seasons.map(y=><option key={y.key} value={y.key} data-source-season={y.sourceYear}>{y.label}</option>)}</select></label>}</div>
    <div className="realTableScroll" role="region" aria-label={pt?'Estatísticas principais':'Main statistics'} tabIndex={0}><table className="realDataTable realSeasonTable"><thead><tr><th scope="col">{pt?'Competição':'Competition'}</th>{main.map(k=><th scope="col" className={k==='tackles'?'realTackles':undefined} key={k}>{labels[k]}</th>)}</tr></thead><tbody>
    {groups.map((g,i)=><tr key={i}><th scope="row"><CompetitionName>{g.name}</CompetitionName><small>{[...new Set(g.rows.map(r=>r.teamName))].join(' · ')} · {realSeasonLabel(g.rows[0].season,g.rows[0].apiLeagueId)}</small></th>{main.map(k=><td className={k==='tackles'?'realTackles':undefined} key={k}>{value(g.aggregate,k)}</td>)}</tr>)}
    {!groups.length&&<tr><td colSpan={main.length+1}>{pt?'Estatísticas indisponíveis.':'Statistics unavailable.'}</td></tr>}
    </tbody></table></div>
    {visible.length>0&&<details className="realStatisticDetails"><summary>{pt?'Outros indicadores':'Other indicators'}</summary><div className="realTableScroll" role="region" aria-label={pt?'Detalhes por competição':'Competition details'} tabIndex={0}><table className="realDataTable"><thead><tr><th scope="col">{pt?'Competição / equipe':'Competition / team'}</th>{[...main,...extra].map(k=><th scope="col" key={k}>{label(k)}</th>)}</tr></thead><tbody>{groups.flatMap(g=>g.rows).map(r=><tr key={r.id}><th scope="row"><CompetitionName>{r.competitionName}</CompetitionName><small>{r.teamName} · {realSeasonLabel(r.season,r.apiLeagueId)}</small></th>{[...main,...extra].map(k=><td key={k}>{value(r,k)}</td>)}</tr>)}</tbody></table></div></details>}
  </section>
}
