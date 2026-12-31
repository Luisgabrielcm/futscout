import Link from 'next/link'
import type { Locale } from '../../lib/i18n'
import { localizedHref } from '../../lib/i18n'
import type { VerifiedClubCompetition } from '../../lib/clubRealSeason'
import type { TrophyRecord } from '../../lib/clubTrophies'
import type { ClubCampaignMilestone } from '../../lib/clubCampaignMilestones'
import type { PitchPlayer } from '../../lib/clubPitchLayout'
import { clubOverviewEconomics, clubOverviewMatches, clubOverviewStandings, clubOverviewTitles, clubPublicReferences } from '../../lib/clubOverview'
import { formatCompactCurrency } from '../../utils/formatCurrency'
import { competitionRound } from './ClubMultiCompetition'
import type { ReactNode } from 'react'
import styles from './ClubOverviewPanels.module.css'
import StadiumLink from './StadiumLink'
import LeagueLogo from './LeagueLogo'
import CompetitionIdentity,{CompetitionName} from './CompetitionIdentity'
import ClubBadge from './ClubBadge'
import {matchOutcome,fixtureStatus} from '../../lib/matchPresentation'
import {standingZone} from '../../lib/clubStandingZones'
import {historicalCompetitionName} from '../../lib/i18n/clubHistory'
import type {PublicCoach,PublicDiagram} from '../../lib/clubHistoryAdmission'
import {ClubKitDiagram} from './ClubKitDiagram'

export type ClubProfileFacts = { founded: number | null; stadium: string | null; stadiumMapUrl?:string|null;realName?:string;coach?:PublicCoach;diagram?:PublicDiagram }

export function ClubInformation({locale, facts, country, league, players}:{locale:Locale;facts:ClubProfileFacts;country:ReactNode;league:ReactNode;players:PitchPlayer[]}) {
  const pt=locale==='pt', summary=clubOverviewEconomics(players), missing=pt?'Não informado':'Not available'
  const coverage=(count:number)=>count<summary.total?` (${count}/${summary.total}; ${pt?'parcial':'partial'})`:''
  return <aside className={styles.information} aria-labelledby="club-information-title">
    <h2 id="club-information-title">{pt?'Informações do clube':'Club information'}</h2>
    <dl className={styles.facts}>
      <div><dt>{pt?'Estádio':'Stadium'}</dt><dd>{facts.stadium?<StadiumLink locale={locale} name={facts.stadium} href={facts.stadiumMapUrl}/>:missing}</dd></div>
      <div><dt>{pt?'Fundação':'Founded'}</dt><dd>{facts.founded??missing}</dd></div>
      <div><dt>{pt?'País':'Country'}</dt><dd>{country}</dd></div>
      <div><dt>{pt?'Liga':'League'}</dt><dd>{league}</dd></div>
      <div><dt>{pt?'Valor do elenco':'Squad market value'}{summary.estimated?` · ${pt?'estimado':'estimated'}`:''}</dt><dd>{summary.values.length?summary.values.map(v=><span key={v.currency}>{formatCompactCurrency(v.value,locale,v.currency)} </span>):'—'}{coverage(summary.valueCoverage)}</dd></div>
      <div><dt>{pt?'Idade média':'Average age'}</dt><dd>{summary.age===null?'—':summary.age.toLocaleString(pt?'pt-BR':'en-US',{maximumFractionDigits:1})}{coverage(summary.ageCoverage)}</dd></div>
    </dl>
  </aside>
}

export function ClubHistory({locale,name,facts,records,campaigns=[],showCampaignHighlights=false,compact=false,currentCompetitions=[],realApplicable=true}:{locale:Locale;name:string;facts:ClubProfileFacts;records:readonly TrophyRecord[];campaigns?:readonly ClubCampaignMilestone[];showCampaignHighlights?:boolean;compact?:boolean;currentCompetitions?:readonly Pick<VerifiedClubCompetition,'name'|'edition'|'fetchedAt'>[];realApplicable?:boolean}) {
  const pt=locale==='pt'
  const verifiedRunners=showCampaignHighlights?records.filter(record=>record.result==='RUNNER_UP'):[]
  const normalized=(value:string)=>value.toLocaleLowerCase('en').replace(/[^a-z0-9]/g,'')
  const alreadyRecorded=(campaign:ClubCampaignMilestone)=>campaign.stage==='RUNNER_UP'&&verifiedRunners.some(record=>{
    const a=normalized(record.competitionName),b=normalized(campaign.competitionName)
    return record.season===campaign.season&&(a===b||(a.length>=5&&b.length>=5&&(a.includes(b)||b.includes(a))))
  })
  const highlights=[
    ...verifiedRunners.map(record=>({key:record.achievementKey,season:record.season,competitionName:record.competitionName,edition:record.edition,stage:'RUNNER_UP' as const,position:undefined as number|undefined})),
    ...campaigns.filter(campaign=>showCampaignHighlights&&!alreadyRecorded(campaign)).map(campaign=>({key:`${campaign.stage}:${campaign.competitionName}:${campaign.season}`,season:campaign.season,competitionName:campaign.competitionName,edition:campaign.edition,stage:campaign.stage,position:campaign.position})),
  ].sort((a,b)=>b.season-a.season||a.key.localeCompare(b.key))
  const label=(item:typeof highlights[number])=>{
    if(item.stage==='SEMIFINAL')return pt?'Semifinalista':'Semi-finalist'
    if(item.stage==='RUNNER_UP')return pt?'Vice-campeão':'Runner-up'
    if(!item.position)return pt?'Campanha de liga':'League campaign'
    if(pt)return `${item.position}º lugar`
    const n=item.position,suffix=n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[n%10]??'th'
    return `${n}${suffix} place`
  }
  if(!realApplicable)return <p className={styles.note}>{pt?'Esta identidade é exclusiva do EA SPORTS FC. Não há histórico Real aplicável a este registro.':'This identity is exclusive to EA SPORTS FC. Real-world history does not apply to this record.'}</p>
  return <div className={styles.history} role="region" aria-label={pt?`História de ${name}`:`History of ${name}`}>
    {!compact&&<p className={styles.context}>{pt?'História · Vida real':'History · Real life'}</p>}
    {facts.founded&&<p>{facts.realName?(pt?`${facts.realName} foi fundado em ${facts.founded}.`:`${facts.realName} was founded in ${facts.founded}.`):(pt?`Fundação comprovada: ${facts.founded}.`:`Verified foundation: ${facts.founded}.`)}</p>}
    {facts.stadium&&<p>{pt?'Estádio':'Stadium'}: <StadiumLink locale={locale} name={facts.stadium} href={facts.stadiumMapUrl}/></p>}
    {!compact&&currentCompetitions.length>0&&<div><p>{pt?'Participação registrada na temporada:':'Recorded season participation:'}</p><ul>{currentCompetitions.map(item=><li key={item.name+':'+item.edition}><CompetitionName>{item.name}</CompetitionName> · {item.edition}{Number.isFinite(new Date(item.fetchedAt).getTime())&&<> · {pt?'atualizado em':'updated'} <time dateTime={new Date(item.fetchedAt).toISOString()}>{new Date(item.fetchedAt).toLocaleDateString(pt?'pt-BR':'en-US',{timeZone:'UTC'})}</time></>}</li>)}</ul></div>}
    {highlights.length>0&&<><p>{pt?'Campanhas de destaque:':'Notable campaigns:'}</p><ul>{(compact?highlights.slice(0,1):highlights).map(item=><li key={item.key}>{label(item)} · <CompetitionName>{item.competitionName}</CompetitionName> ({item.edition})</li>)}</ul></>}
    {!facts.founded&&!facts.stadium&&!highlights.length&&<p>{pt?'Informações históricas ainda não disponíveis.':'Historical information is not available yet.'}</p>}
    {!compact&&<ClubCoachHistory locale={locale} coach={facts.coach}/>}
    {!compact&&(facts.diagram?<ClubKitDiagram locale={locale} name={facts.realName??name} diagram={facts.diagram}/>:<p className={styles.note}>{pt?'Uniformes autorizados desta edição ainda não disponíveis.':'Authorised kit images for this edition are not available yet.'}</p>)}
    {!compact&&showCampaignHighlights&&<p className={styles.note}>{pt?'Acervo parcial. Outras campanhas dependem de comprovação.':'Partial archive. Other campaigns require verification.'}</p>}
  </div>
}
export function ClubCoachHistory({locale,coach}:{locale:Locale;coach?:PublicCoach}){
  const pt=locale==='pt'
  if(!coach)return <p className={styles.note}>{pt?'Treinador atual ainda não comprovado.':'Current coach not yet verified.'}</p>
  const labels={REPORTED_CURRENT:pt?'Treinador informado':'Reported coach',ANNOUNCED_2027:pt?'Treinador anunciado para 2027':'Coach announced for 2027',
    ANNOUNCED_DEPARTURE:pt?'Saída anunciada; efetivação ainda não comprovada':'Departure announced; effective date not yet verified',
    VACANT:pt?'Cargo de treinador informado como vago':'Coaching position reported vacant',SUCCESSOR_UNPROVED:pt?'Saída confirmada; sucessor ainda não comprovado':'Departure confirmed; successor not yet verified',
    HISTORICAL:pt?'Clube histórico; treinador atual não se aplica':'Historical club; a current coach does not apply',DATED_APPOINTMENT:pt?'Última nomeação comprovada':'Latest verified appointment'}
  const stamp=coach.sourceDate??coach.asOf
  return <div><p>{labels[coach.status]}{coach.name?': '+coach.name:'.'}</p>
    <p className={styles.note}>{coach.sourceDate?(pt?'Fonte de':'Source dated'):(pt?'Referência consultada em':'Reference checked on')} <time dateTime={stamp}>{new Date(stamp).toLocaleDateString(pt?'pt-BR':'en-US',{timeZone:'UTC'})}</time></p></div>
}
export function ClubReferences({locale,records}:{locale:Locale;records:readonly TrophyRecord[]}) {
  const pt=locale==='pt', urls=clubPublicReferences(records)
  return <div className={styles.references}>
    <p>{pt?'Fontes públicas disponíveis para as informações históricas e conquistas deste clube.':'Public sources available for this club’s historical information and achievements.'}</p>
    {urls.length?<ul>{urls.map(url=><li key={url}><a href={url} rel="noreferrer">{new URL(url).hostname}</a></li>)}</ul>:<p>{pt?'Referências públicas adicionais ainda não disponíveis.':'Additional public references are not available yet.'}</p>}
    <Link href={localizedHref(locale,'/creditos')}>{pt?'Créditos e atribuições':'Credits and attribution'}</Link>
  </div>
}

export function ClubOverviewSummaries({locale,name,facts,competitions,primaryLeagueId=null,teamId,records,campaigns=[],showCampaignHighlights=false,href,now}:{locale:Locale;name:string;facts:ClubProfileFacts;competitions:VerifiedClubCompetition[];primaryLeagueId?:number|null;teamId:number|null;records:readonly TrophyRecord[];campaigns?:readonly ClubCampaignMilestone[];showCampaignHighlights?:boolean;href:(tab:string)=>string;now:Date}) {
  const pt=locale==='pt', matches=clubOverviewMatches(teamId,competitions,now), standings=clubOverviewStandings(teamId,competitions), titles=clubOverviewTitles(records,locale)
  const panel=(key:string,title:string,tab:string,content:ReactNode)=><section key={key} className={styles.summary} aria-labelledby={`club-summary-${key}`}><div className={styles.heading}><h2 id={`club-summary-${key}`}>{title}</h2><Link href={href(tab)}>{pt?'Ver tudo':'View all'} <span aria-hidden="true">↗</span></Link></div>{content}</section>
  const empty=(text:string)=><p className={styles.note}>{text}</p>
  const matchList=(list:typeof matches.results,results:boolean)=>list.length?<ul className={styles.matches}>{list.map(match=>{
    const competition=competitions.find(c=>c.providerLeagueId===match.competitionId)
    const outcome=results?matchOutcome(match,teamId):null
    const outcomeText=outcome?({win:pt?'Vitória':'Win',draw:pt?'Empate':'Draw',loss:pt?'Derrota':'Loss'}[outcome]):null
    const team=(id:number,label:string)=>{
      const content=<><ClubBadge locale={locale} name={label} asset={competition?.standingsCrests?.[id]} size="medium"/><span>{label}</span></>
      const path=competition?.clubPaths?.[id]
      return path?<Link className={styles.team} href={localizedHref(locale,path)}>{content}</Link>:<span className={styles.team}>{content}</span>
    }
    const status=fixtureStatus(match.status,locale)
    return <li key={match.id}>
      <div className={styles.matchMeta}><CompetitionIdentity locale={locale} name={match.competitionName} asset={competition?.competitionAsset} href={`${href('fixtures')}&competition=${match.competitionId}`}/><time dateTime={match.date}>{new Date(match.date).toLocaleDateString(pt?'pt-BR':'en-US',{timeZone:'UTC',day:'2-digit',month:'short'})}{match.status==='NS'?' · '+new Date(match.date).toLocaleTimeString(pt?'pt-BR':'en-US',{timeZone:'UTC',hour:'2-digit',minute:'2-digit'})+' UTC':''}</time></div>
      <div className={styles.fixture}>{team(match.homeId,match.home)}<strong className={styles.score}>{results?match.homeGoals+' × '+match.awayGoals:'×'}</strong>{team(match.awayId,match.away)}</div>
      {(status||outcome)&&<div className={styles.resultMeta}>{outcome&&<span className={styles.outcome} data-outcome={outcome} aria-label={outcomeText!}>{({win:pt?'V':'W',draw:pt?'E':'D',loss:pt?'D':'L'}[outcome])} · {outcomeText}</span>}{status&&<span>{status}{match.status==='PEN'&&match.penaltyHome!==undefined&&match.penaltyAway!==undefined?' · '+match.penaltyHome+' × '+match.penaltyAway:''}</span>}</div>}
    </li>
  })}</ul>:empty(pt?(results?'Resultados ainda não disponíveis.':'Próximos jogos ainda não divulgados.'):(results?'Results are not available yet.':'Upcoming fixtures have not been announced yet.'))
  return <div className={styles.summaries}>
    {panel('standings',pt?'Classificação nas competições':'Competition standings','standings',<><p className={styles.context}>{pt?'Vida real':'Real life'}</p>{standings.length?<ul className={styles.standings}>{standings.map((s,index)=><li key={s.competition.providerLeagueId+'-'+index} data-zone={s.row&&s.competition.type==='League'&&s.competition.providerLeagueId===primaryLeagueId?standingZone(s.row.description)??undefined:undefined}>
      <Link className={styles.competition} href={`${href('standings')}&competition=${s.competition.providerLeagueId}`}><LeagueLogo locale={locale} name={s.competition.name} asset={s.competition.competitionAsset}/><div><strong><CompetitionName>{s.competition.name}</CompetitionName></strong><small>{s.competition.edition}{s.group&&s.competition.standings&&s.competition.standings.length>1?' · '+s.group:''}{s.competition.final?' · Final':''}</small></div></Link>
      {s.row?<><dl className={styles.highlights}><div><dt>{pt?'Posição':'Position'}</dt><dd>{pt?s.row.rank+'º':'#'+s.row.rank}</dd></div><div><dt>{pt?'Pontos':'Points'}</dt><dd>{s.row.points}</dd></div></dl><dl className={styles.statistics}>{[[pt?'Jogos':'Played',s.row.played],[pt?'Vitórias':'Wins',s.row.wins],[pt?'Empates':'Draws',s.row.draws],[pt?'Derrotas':'Losses',s.row.losses],[pt?'Saldo':'Goal diff.',s.row.goalDifference]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{s.row.description&&<small>{s.row.description}</small>}</>:<p>{competitionRound(s.stage,locale)}</p>}
    </li>)}</ul>:empty(pt?'Classificação ainda não disponível.':'Standings are not available yet.')}</>)}
    {panel('upcoming',pt?'Próximos jogos':'Upcoming fixtures','fixtures',<><p className={styles.context}>{pt?'Vida real · datas UTC':'Real life · UTC dates'}</p>{matchList(matches.upcoming,false)}</>)}
    {panel('results',pt?'Últimos resultados':'Latest results','fixtures',<><p className={styles.context}>{pt?'Vida real':'Real life'}</p>{matchList(matches.results,true)}</>)}
    {panel('trophies',pt?'Principais títulos':'Selected titles','trophies',<>{titles.length?<ul className={styles.titles}>{titles.map(group=><li key={group.name}><div className={styles.competition}><LeagueLogo locale={locale} name={group.name} asset={competitions.find(c=>'api-football-'+c.providerLeagueId===group.competitionKey)?.competitionAsset}/><strong><CompetitionName>{historicalCompetitionName(group.name,locale)}</CompetitionName></strong><b className={styles.titleCount}>{group.editions.length}</b></div><span>{group.editions.join(', ')}</span></li>)}</ul>:empty(pt?'Títulos ainda não comprovados.':'Titles not yet verified.')}<p className={styles.note}>{pt?'Acervo parcial de conquistas comprovadas.':'Partial archive of verified achievements.'}</p></>)}
    {panel('history',pt?'História do clube':'Club history','history',<ClubHistory locale={locale} name={name} facts={facts} records={records} campaigns={campaigns} showCampaignHighlights={showCampaignHighlights} compact/>)}
  </div>
}
