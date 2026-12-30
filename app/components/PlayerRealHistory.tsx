import { realSeasonLabel } from "../../lib/realCompetitionSeason"
import type { Locale } from "../../lib/i18n"
import type { PlayerHistoryData } from "../../types/playerHistory"
import { displayCareerDate } from "../../lib/playerCareerPresentation"
import { CompetitionName } from "./CompetitionIdentity"
/** Receives only a provenance-validated projection. No legacy/raw observations. */
export default function PlayerRealHistory({locale,section,data,collapseEmpty=false}:{locale:Locale;section:'summary'|'trophies'|'transfers';data?:PlayerHistoryData|null;collapseEmpty?:boolean}) {
  const pt=locale==='pt',verified=data?.source.trim()?data:null
  const title=section==='summary'?(pt?'Resumo da carreira':'Career summary'):section==='trophies'?(pt?'Títulos':'Honours'):(pt?'Transferências':'Transfers')
  const labels=section==='summary'?(pt?['Partidas','Gols','Assistências','Títulos','Clubes']:['Appearances','Goals','Assists','Honours','Clubs']):section==='trophies'?(pt?['Competição','Clube ou seleção','Temporada']:['Competition','Club or national team','Season']):(pt?['Data','Origem','Destino','Valor ou tipo']:['Date','From','To','Fee or type'])
  const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:'—'
  const transfers=[...(verified?.transfers??[])].filter(t=>Number.isFinite(Date.parse(t.date))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
  const hasData = section === 'summary' ? Object.values(verified?.summary ?? {}).some(v => typeof v === 'number') : section === 'trophies' ? !!verified?.trophies?.length : !!transfers.length
  if (collapseEmpty && !hasData) return <details className="realHistoryEmpty profileSection">
    <summary id={'real-'+section+'-title'}>{title}</summary><p className="mutedText">{pt ? 'Nenhum registro comprovado disponível.' : 'No verified records available.'}</p>
  </details>
  return <section className="profileSection realHistorySection" aria-labelledby={'real-'+section+'-title'}>
    <h2 id={'real-'+section+'-title'}>{title}</h2>
    <div className="realTableScroll" role="region" aria-label={title} tabIndex={0}><table className="realDataTable"><thead><tr>{labels.map(l=><th scope="col" key={l}>{l}</th>)}</tr></thead>
    <tbody>{section==='summary'?<tr>{(['appearances','goals','assists','trophies','clubs'] as const).map(k=><td key={k}>{count(verified?.summary?.[k])}</td>)}</tr>:section==='trophies'?verified?.trophies?.length?verified.trophies.map((r,i)=><tr key={i}><th scope="row"><CompetitionName>{r.competition}</CompetitionName></th><td>{r.team??'—'}</td><td data-source-season={r.season}>{realSeasonLabel(r.season,r.apiLeagueId)}</td></tr>):<tr><td colSpan={3}>{pt?'Nenhuma conquista comprovada disponível.':'No verified honours available.'}</td></tr>:transfers.length?transfers.map((r,i)=><tr key={i}><td>{displayCareerDate(r.date,locale)}</td><td>{r.from??'—'}</td><td>{r.to??'—'}</td><td>{r.typeRaw??'—'}</td></tr>):<tr><td colSpan={4}>{pt?'Nenhuma transferência comprovada disponível.':'No verified transfers available.'}</td></tr>}</tbody></table></div>
  </section>
}
