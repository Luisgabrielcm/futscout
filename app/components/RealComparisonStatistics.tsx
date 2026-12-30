"use client"
import { useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import type { Locale } from "../../lib/i18n"
import { realSeasonKey, realSeasonOptions } from "../../lib/realCompetitionSeason"
import { REAL_STAT_METRICS, REAL_STAT_GROUPS, realMetricValue, realMetricWinner, realStatisticChoices } from "../../lib/realStatisticComparison"
import type { PublicSeasonStatistic } from "../../lib/publicSeasonStatistics"

type Player={id:string;name:string;position:string;rows:PublicSeasonStatistic[]}
export default function RealComparisonStatistics({locale,players}:{locale:Locale;players:[Player,Player]}) {
  const en=locale==='en',params=useSearchParams(),router=useRouter(),[pending,startTransition]=useTransition()
  const options=realSeasonOptions(players.flatMap(player=>player.rows))
  const shared=options.find(option=>players.every(player=>player.rows.some(row=>realSeasonKey(row)===option.key)))
  const season=options.some(option=>option.key===params.get('statSeason'))?params.get('statSeason')!:shared?.key??options[0]?.key??''
  const mode=params.get('statMode')==='per90'?'per90':'total'
  const scopes=players.map(player=>realStatisticChoices(player.rows.filter(row=>realSeasonKey(row)===season)))
  const selected=scopes.map((rows,index)=>rows.find(row=>row.id===params.get(index?'statB':'statA'))??rows[0])
  const change=(key:string,value:string)=>{const next=new URLSearchParams(params.toString());next.set(key,value);if(key==='statSeason'){next.delete('statA');next.delete('statB')}startTransition(()=>router.replace('?'+next.toString(),{scroll:false}))}
  const format=(n:number,key:string)=>n.toLocaleString(en?'en-GB':'pt-BR',{maximumFractionDigits:key==='rating'||mode==='per90'?2:0})
  const keeper=players.some((player,index)=>player.position==='GOL'||selected[index]?.position==='Goalkeeper')
  return <section className="realComparisonStatistics" data-domain="real" aria-label={en?'Real-life statistics':'Estatísticas da Vida Real'} aria-busy={pending}>
    <div className="comparisonStatisticFilters">
      <label className="playerSearchField">{en?'Season':'Temporada'}<select name="statSeason" value={season} disabled={pending||!options.length} onChange={event=>change('statSeason',event.target.value)}>{!options.length&&<option value="">—</option>}{options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}</select></label>
      <label className="playerSearchField">{en?'Display':'Exibir'}<select name="statMode" value={mode} disabled={pending} onChange={event=>change('statMode',event.target.value)}><option value="total">{en?'Totals':'Totais'}</option><option value="per90">{en?'Per 90 minutes':'Por 90 minutos'}</option></select></label>
      {players.map((player,index)=><label className="playerSearchField" key={player.id}>{player.name}<select className="competitionName" aria-label={(en?'Competition / team: ':'Competição / equipe: ')+player.name} name={index?'statB':'statA'} value={selected[index]?.id??''} disabled={pending||!scopes[index].length} onChange={event=>change(index?'statB':'statA',event.target.value)}>{!scopes[index].length&&<option value="">—</option>}{scopes[index].map(row=><option key={row.id} value={row.id}>{row.competitionName} · {row.scopeKind==='COMPETITION_TOTAL'?(en?'All teams':'Todos os clubes'):row.teamName}</option>)}</select></label>)}
    </div>
    <table className="comparisonTable realComparisonTable"><colgroup><col style={{width:"26%"}} /><col /><col /></colgroup><thead className="srOnly"><tr><th>{en?'Indicator':'Indicador'}</th>{players.map(player=><th key={player.id}>{player.name}</th>)}</tr></thead>
      {REAL_STAT_GROUPS.map(([group,pt,label])=>{
        if(group==='goalkeeping'&&!keeper)return null
        const metrics=REAL_STAT_METRICS.filter(metric=>metric[3]===group&&(selected.some(row=>realMetricValue(row,metric[0],'total')!==null)||['appearances','minutes','rating','goals','assists'].includes(metric[0])||keeper&&group==='goalkeeping'))
        if(!metrics.length)return null
        return <tbody key={group}><tr className="realComparisonGroup"><th scope="rowgroup" colSpan={3}>{en?label:pt}</th></tr>{metrics.map(metric=>{
          const [key,pt,label,,,direction]=metric,values=selected.map(row=>realMetricValue(row,key,mode)),winner=realMetricWinner(values.map(value=>value==null?null:Number(value.toFixed(2))),direction),maximum=Math.max(...values.filter((n):n is number=>n!==null),0)
          return <tr key={key} data-stat={key}><th scope="row">{en?label:pt}</th>{values.map((value,index)=><td key={players[index].id} className={winner===index?'comparisonHigher':undefined} data-value={value??undefined}>
            <span className="realComparisonValue">{value===null?'—':format(value,key)}</span>{value!==null&&maximum>0&&<span className="comparisonStatBar" aria-hidden="true" style={{width:`${Math.min(100,value/maximum*100)}%`}} />}{winner===index&&<span className="srOnly">{en?'Best result':'Melhor resultado'}</span>}
          </td>)}</tr>
        })}</tbody>
      })}
    </table>
    {!players.some(player=>player.rows.length>0)&&<p className="playersEmpty" role="status">{en?'Statistics unavailable.':'Estatísticas indisponíveis.'}</p>}
  </section>
}
