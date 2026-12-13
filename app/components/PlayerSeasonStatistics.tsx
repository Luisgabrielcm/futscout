"use client"
import React, { useState } from "react"
import type { Locale } from "../../lib/i18n"
import { type RealStatisticView } from "../../lib/realStatistics"
import { realSeasonKey, realSeasonLabel, realSeasonOptions } from "../../lib/realCompetitionSeason"
const main=['appearances','goals','assists','yellowCards','redCards','tackles','minutes'] as const
const extra=['lineups','shots','shotsOnTarget','passes','keyPasses','interceptions','duels','duelsWon','dribbles','dribblesSuccess','foulsDrawn','foulsCommitted'] as const
/** No sum is safe without match-level disjointness or a provider total. */
export function competitionGroups(rows:RealStatisticView[]) {
  const groups=new Map<string,RealStatisticView[]>()
  for(const row of rows){const key=row.apiLeagueId!=null?'id:'+row.apiLeagueId:'unknown:'+row.id;const group=groups.get(key)??[];group.push(row);groups.set(key,group)}
  return [...groups.values()].map(group=>{
    const signature=(r:RealStatisticView)=>JSON.stringify([r.apiTeamId,r.teamName,...main.map(k=>r[k]??null),...extra.map(k=>r[k]??null)])
    const distinct=[...new Map(group.map(r=>[signature(r),r])).values()]
    return {name:group[0].competitionName,rows:distinct,aggregate:distinct.length===1?distinct[0]:null}
  })
}
export default function PlayerSeasonStatistics({locale,rows}:{locale:Locale;rows:RealStatisticView[]}) {
  const pt=locale==='pt',seasons=realSeasonOptions(rows),[selected,setSelected]=useState<string|null>(null),season=selected!=null&&seasons.some(s=>s.key===selected)?selected:seasons[0]?.key,visible=rows.filter(row=>realSeasonKey(row)===season),groups=competitionGroups(visible)
  const labels=pt?{appearances:'Partidas',goals:'Gols',assists:'Assistências',yellowCards:'Amarelos',redCards:'Vermelhos',tackles:'Desarmes',minutes:'Minutos',lineups:'Titularidades',shots:'Finalizações',shotsOnTarget:'No alvo',passes:'Passes',keyPasses:'Passes decisivos',interceptions:'Interceptações',duels:'Duelos',duelsWon:'Duelos ganhos',dribbles:'Dribles tentados',dribblesSuccess:'Dribles certos',foulsDrawn:'Faltas sofridas',foulsCommitted:'Faltas cometidas'}:{appearances:'Appearances',goals:'Goals',assists:'Assists',yellowCards:'Yellow cards',redCards:'Red cards',tackles:'Tackles',minutes:'Minutes',lineups:'Starts',shots:'Shots',shotsOnTarget:'On target',passes:'Passes',keyPasses:'Key passes',interceptions:'Interceptions',duels:'Duels',duelsWon:'Duels won',dribbles:'Dribble attempts',dribblesSuccess:'Successful dribbles',foulsDrawn:'Fouls drawn',foulsCommitted:'Fouls committed'}
  const value=(r:RealStatisticView|null,k:typeof main[number]|typeof extra[number])=>r?.[k]??'—'
  return <section id="statistics" className="profileSection realSeasonStatistics" data-domain="real" aria-labelledby="statistics-title">
    <div className="realSectionHeading"><h2 id="statistics-title">{pt?'Estatísticas por temporada':'Season statistics'}</h2>
    {seasons.length>0&&<label>{pt?'Temporada':'Season'} <select value={season} onChange={e=>setSelected(e.target.value)}>{seasons.map(y=><option key={y.key} value={y.key} data-source-season={y.sourceYear}>{y.label}</option>)}</select></label>}</div>
    <div className="realTableScroll" role="region" aria-label={pt?'Estatísticas principais':'Main statistics'} tabIndex={0}><table className="realDataTable realSeasonTable"><thead><tr><th scope="col">{pt?'Competição':'Competition'}</th>{main.map(k=><th scope="col" className={k==='tackles'?'realTackles':undefined} key={k}>{labels[k]}</th>)}</tr></thead><tbody>
    {groups.map((g,i)=><tr key={i}><th scope="row">{g.name}<small>{[...new Set(g.rows.map(r=>r.teamName))].join(' · ')} · {realSeasonLabel(g.rows[0].season,g.rows[0].apiLeagueId)}</small>{!g.aggregate&&<small>{pt?'Registros sobrepostos ou não conciliados':'Overlapping or unreconciled records'}</small>}</th>{main.map(k=><td className={k==='tackles'?'realTackles':undefined} key={k}>{value(g.aggregate,k)}</td>)}</tr>)}
    {!groups.length&&<tr><td colSpan={8}>{pt?'Estatísticas indisponíveis.':'Statistics unavailable.'}</td></tr>}
    </tbody></table></div>
    <p className="mutedText">{pt?'Cobertura parcial. — indica dado não informado. Totais omitidos quando a soma não pode ser comprovada.':'Partial coverage. — means not reported. Totals omitted when a valid sum cannot be established.'}</p>
    {visible.length>0&&<details className="realStatisticDetails"><summary>{pt?'Outros indicadores':'Other indicators'}</summary><div className="realTableScroll" role="region" aria-label={pt?'Detalhes por competição':'Competition details'} tabIndex={0}><table className="realDataTable"><thead><tr><th scope="col">{pt?'Competição / equipe':'Competition / team'}</th>{[...main,...extra].map(k=><th scope="col" key={k}>{labels[k]}</th>)}</tr></thead><tbody>{groups.flatMap(g=>g.rows).map(r=><tr key={r.id}><th scope="row">{r.competitionName}<small>{r.teamName} · {realSeasonLabel(r.season,r.apiLeagueId)}</small></th>{[...main,...extra].map(k=><td key={k}>{value(r,k)}</td>)}</tr>)}</tbody></table></div></details>}
  </section>
}
