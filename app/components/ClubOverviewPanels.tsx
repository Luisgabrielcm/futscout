import Link from 'next/link'
import type { Locale } from '../../lib/i18n'
import { localizedHref } from '../../lib/i18n'
import type { VerifiedClubCompetition } from '../../lib/clubRealSeason'
import type { TrophyRecord } from '../../lib/clubTrophies'
import type { PitchPlayer } from '../../lib/clubPitchLayout'
import { clubOverviewEconomics, clubOverviewMatches, clubOverviewStandings, clubOverviewTitles, clubPublicReferences } from '../../lib/clubOverview'
import { formatCompactCurrency } from '../../utils/formatCurrency'
import { competitionRound } from './ClubMultiCompetition'
import type { ReactNode } from 'react'
import styles from './ClubOverviewPanels.module.css'

export type ClubProfileFacts = { founded: number | null; stadium: string | null }

export function ClubInformation({locale, facts, country, league, players}:{locale:Locale;facts:ClubProfileFacts;country:ReactNode;league:ReactNode;players:PitchPlayer[]}) {
  const pt=locale==='pt', summary=clubOverviewEconomics(players), missing=pt?'Não informado':'Not available'
  const coverage=(count:number)=>count<summary.total?` (${count}/${summary.total}; ${pt?'parcial':'partial'})`:''
  return <aside className={styles.information} aria-labelledby="club-information-title">
    <h2 id="club-information-title">{pt?'Informações do clube':'Club information'}</h2>
    <dl className={styles.facts}>
      <div><dt>{pt?'Estádio':'Stadium'}</dt><dd>{facts.stadium??missing}</dd></div>
      <div><dt>{pt?'Fundação':'Founded'}</dt><dd>{facts.founded??missing}</dd></div>
      <div><dt>{pt?'País':'Country'}</dt><dd>{country}</dd></div>
      <div><dt>{pt?'Liga':'League'}</dt><dd>{league}</dd></div>
      <div><dt>{pt?'Valor do elenco':'Squad market value'}{summary.estimated?` · ${pt?'estimado':'estimated'}`:''}</dt><dd>{summary.values.length?summary.values.map(v=><span key={v.currency}>{formatCompactCurrency(v.value,locale,v.currency)} </span>):'—'}{coverage(summary.valueCoverage)}</dd></div>
      <div><dt>{pt?'Idade média':'Average age'}</dt><dd>{summary.age===null?'—':summary.age.toLocaleString(pt?'pt-BR':'en-US',{maximumFractionDigits:1})}{coverage(summary.ageCoverage)}</dd></div>
    </dl>
  </aside>
}

export function ClubHistory({locale,name,facts,records,compact=false}:{locale:Locale;name:string;facts:ClubProfileFacts;records:readonly TrophyRecord[];compact?:boolean}) {
  const pt=locale==='pt', titles=clubOverviewTitles(records)
  return <div className={styles.history}>
    {facts.founded&&<p>{pt?`${name} foi fundado em ${facts.founded}.`:`${name} was founded in ${facts.founded}.`}</p>}
    {facts.stadium&&<p>{pt?'Estádio':'Stadium'}: {facts.stadium}.</p>}
    {titles.length>0&&<><p>{pt?'Conquistas registradas no acervo disponível:':'Achievements recorded in the available archive:'}</p><ul>{titles.slice(0,compact?1:3).map(group=><li key={group.name}>{group.name} · {group.editions.join(', ')}</li>)}</ul></>}
    {!facts.founded&&!facts.stadium&&!titles.length&&<p>{pt?'Informações históricas ainda não disponíveis.':'Historical information is not available yet.'}</p>}
    {!compact&&<p className={styles.note}>{pt?'Acervo parcial. A ausência de um registro não significa ausência de história ou de títulos.':'Partial archive. A missing record does not mean a club has no history or titles.'}</p>}
  </div>
}

export function ClubReferences({locale,records}:{locale:Locale;records:readonly TrophyRecord[]}) {
  const pt=locale==='pt', urls=clubPublicReferences(records)
  return <div className={styles.references}>
    <p>{pt?'Fontes públicas disponíveis para as informações históricas e conquistas deste clube.':'Public sources available for this club’s historical information and achievements.'}</p>
    {urls.length?<ul>{urls.map(url=><li key={url}><a href={url} rel="noreferrer">{new URL(url).hostname}</a></li>)}</ul>:<p>{pt?'Referências públicas adicionais ainda não disponíveis.':'Additional public references are not available yet.'}</p>}
    <Link href={localizedHref(locale,'/creditos')}>{pt?'Créditos e atribuições':'Credits and attribution'}</Link>
  </div>
}

export function ClubOverviewSummaries({locale,name,facts,competitions,teamId,records,href,now}:{locale:Locale;name:string;facts:ClubProfileFacts;competitions:VerifiedClubCompetition[];teamId:number|null;records:readonly TrophyRecord[];href:(tab:string)=>string;now:Date}) {
  const pt=locale==='pt', matches=clubOverviewMatches(teamId,competitions,now), standings=clubOverviewStandings(teamId,competitions), titles=clubOverviewTitles(records)
  const panel=(key:string,title:string,tab:string,content:ReactNode)=><section key={key} className={styles.summary} aria-labelledby={`club-summary-${key}`}><div className={styles.heading}><h2 id={`club-summary-${key}`}>{title}</h2><Link href={href(tab)}>{pt?'Ver tudo':'View all'} <span aria-hidden="true">↗</span></Link></div>{content}</section>
  const empty=(text:string)=><p className={styles.note}>{text}</p>
  const matchList=(list:typeof matches.results,results:boolean)=>list.length?<ul className={styles.matches}>{list.map(match=><li key={match.id}><div><time dateTime={match.date}>{new Date(match.date).toLocaleDateString(pt?'pt-BR':'en-US',{timeZone:'UTC',day:'2-digit',month:'short'})}</time><small>{match.competitionName}</small></div><strong>{match.home} <span>{results?`${match.homeGoals} × ${match.awayGoals}`:'×'}</span> {match.away}</strong></li>)}</ul>:empty(pt?(results?'Resultados ainda não disponíveis.':'Próximos jogos ainda não divulgados.'):(results?'Results are not available yet.':'Upcoming fixtures have not been announced yet.'))
  return <div className={styles.summaries}>
    {panel('standings',pt?'Classificação nas competições':'Competition standings','standings',<><p className={styles.context}>{pt?'Vida real':'Real life'}</p>{standings.length?<ul className={styles.standings}>{standings.map((s,index)=><li key={`${s.competition.providerLeagueId}-${index}`}><div><strong>{s.competition.name}</strong><small>{s.competition.edition}{s.group?` · ${s.group}`:''}{s.competition.final?` · ${pt?'Final':'Final'}`:''}</small></div><span>{s.row?`${pt?s.row.rank+'º':'#'+s.row.rank} · ${s.row.points} pts`:competitionRound(s.stage,locale)}</span></li>)}</ul>:empty(pt?'Classificação ainda não disponível.':'Standings are not available yet.')}</>)}
    {panel('upcoming',pt?'Próximos jogos':'Upcoming fixtures','fixtures',<><p className={styles.context}>{pt?'Vida real · datas UTC':'Real life · UTC dates'}</p>{matchList(matches.upcoming,false)}</>)}
    {panel('results',pt?'Últimos resultados':'Latest results','fixtures',<><p className={styles.context}>{pt?'Vida real':'Real life'}</p>{matchList(matches.results,true)}</>)}
    {panel('trophies',pt?'Principais títulos':'Selected titles','trophies',<>{titles.length?<ul className={styles.titles}>{titles.map(group=><li key={group.name}><strong>{group.name}</strong><span>{group.editions.join(', ')}</span></li>)}</ul>:empty(pt?'Títulos ainda não comprovados.':'Titles not yet verified.')}<p className={styles.note}>{pt?'Acervo parcial de conquistas comprovadas.':'Partial archive of verified achievements.'}</p></>)}
    {panel('history',pt?'História do clube':'Club history','history',<ClubHistory locale={locale} name={name} facts={facts} records={records} compact/>)}
  </div>
}
