import {CompetitionName} from './CompetitionIdentity'
import type {TrophyRecord} from '../../lib/clubTrophies'
import styles from './ClubTrophies.module.css'
import {historicalCompetitionName} from '../../lib/i18n/clubHistory'
import {historicalTitleDisplay} from '../../lib/i18n/clubHistory'

export function ClubTrophies({locale,records,realApplicable=true}:{locale:'pt'|'en';records:readonly TrophyRecord[];realApplicable?:boolean}){
  const pt=locale==='pt',champions=records.filter(r=>r.result==='CHAMPION')
    .toSorted((a,b)=>b.season-a.season||b.edition.localeCompare(a.edition)||a.competitionName.localeCompare(b.competitionName))
  const number=new Intl.NumberFormat(pt?'pt-BR':'en-US')
  return <section className="directorySection" aria-labelledby="club-trophies-title">
    <h2 id="club-trophies-title">{pt?'Títulos':'Titles'}</h2>
    {!realApplicable?<p className={styles.note}>{pt?'Esta identidade é exclusiva do EA SPORTS FC. Não há conquistas Reais aplicáveis a este registro.':'This identity is exclusive to EA SPORTS FC. Real-world honours do not apply to this record.'}</p>:<>
    <p className={styles.note}>{pt?'Vida real · Acervo parcial de conquistas comprovadas. Os registros abaixo não representam necessariamente o total histórico do clube.':'Real life · Partial archive of verified achievements. The records below do not necessarily represent the club’s historical total.'}</p>
    {champions.length ? <>
      <p className={styles.total}><strong>{number.format(champions.length)}</strong> {pt?(champions.length===1?'título comprovado':'títulos comprovados'):(champions.length===1?'verified title':'verified titles')}</p>
      {(['DOMESTIC','CONTINENTAL'] as const).map(category=>{
        const selected=champions.filter(r=>r.category===category)
        if(!selected.length)return null
        const groups=new Map<string,TrophyRecord[]>()
        for(const record of selected){const key=record.competitionKey+':'+record.phase;groups.set(key,[...(groups.get(key)??[]),record])}
        return <section key={category} className={styles.category} aria-label={category==='DOMESTIC'?(pt?'Títulos domésticos':'Domestic titles'):(pt?'Títulos continentais':'Continental titles')}>
          <h3>{category==='DOMESTIC'?(pt?'Domésticos':'Domestic'):(pt?'Continentais':'Continental')} <span>({number.format(selected.length)})</span></h3>
          <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={pt?'Competições e temporadas':'Competitions and seasons'}><table>
            <thead><tr><th scope="col">{pt?'Competição':'Competition'}</th><th scope="col">{pt?'Temporadas':'Seasons'}</th><th scope="col"><span className={styles.fullCount}>{pt?'Comprovados':'Verified'}</span><abbr className={styles.compactCount} title={pt?'Títulos comprovados':'Verified titles'}>{pt?'Qtd.':'Count'}</abbr></th></tr></thead>
            <tbody>{[...groups].map(([key,items])=><tr key={key}><th scope="row"><CompetitionName>{historicalCompetitionName(historicalTitleDisplay(items[0],locale),locale)}</CompetitionName></th><td>{items.map(r=>r.edition).join(', ')}</td><td>{number.format(items.length)}</td></tr>)}</tbody>
          </table></div>
        </section>
      })}
    </> : <p className="playersEmpty">{pt?'Nenhum registro de título comprovado neste acervo.':'No verified title record in this archive.'}</p>}
    </>}
  </section>
}
