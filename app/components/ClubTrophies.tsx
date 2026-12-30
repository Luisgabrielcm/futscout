import {CompetitionName} from './CompetitionIdentity'
import type {TrophyRecord} from '../../lib/clubTrophies'
import styles from './ClubTrophies.module.css'

export function ClubTrophies({locale,records}:{locale:'pt'|'en';records:readonly TrophyRecord[]}){
  const pt=locale==='pt',champions=records.filter(r=>r.result==='CHAMPION'),runners=records.filter(r=>r.result==='RUNNER_UP')
  const number=new Intl.NumberFormat(pt?'pt-BR':'en-US')
  return <section className="directorySection" aria-labelledby="club-trophies-title">
    <h2 id="club-trophies-title">{pt?'Troféus':'Trophies'}</h2>
    {champions.length ? <>
      <p className={styles.total}><strong>{number.format(champions.length)}</strong> {pt?(champions.length===1?'título comprovado':'títulos comprovados'):(champions.length===1?'verified title':'verified titles')}</p>
      <p>{pt?'Acervo parcial: somente conquistas com evidência validada.':'Partial archive: only achievements supported by validated evidence.'}</p>
      {(['DOMESTIC','CONTINENTAL'] as const).map(category=>{
        const selected=champions.filter(r=>r.category===category)
        if(!selected.length)return null
        const groups=new Map<string,TrophyRecord[]>()
        for(const record of selected){const key=record.competitionKey+':'+record.phase;groups.set(key,[...(groups.get(key)??[]),record])}
        return <section key={category} className={styles.category} aria-label={category==='DOMESTIC'?(pt?'Títulos domésticos':'Domestic titles'):(pt?'Títulos continentais':'Continental titles')}>
          <h3>{category==='DOMESTIC'?(pt?'Domésticos':'Domestic'):(pt?'Continentais':'Continental')} <span>({number.format(selected.length)})</span></h3>
          <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={pt?'Competições e temporadas':'Competitions and seasons'}><table>
            <thead><tr><th scope="col">{pt?'Competição':'Competition'}</th><th scope="col">{pt?'Temporadas':'Seasons'}</th><th scope="col">{pt?'Comprovados':'Verified'}</th></tr></thead>
            <tbody>{[...groups].map(([key,items])=><tr key={key}><th scope="row"><CompetitionName>{items[0].competitionName}</CompetitionName></th><td>{items.map(r=>r.edition).join(', ')}</td><td>{number.format(items.length)}</td></tr>)}</tbody>
          </table></div>
        </section>
      })}
    </> : <p className="playersEmpty">{pt?'Títulos ainda não comprovados':'Titles not yet verified'}</p>}
    {!!runners.length&&<details className={styles.placements}><summary>{pt?'Vice-campeonatos comprovados':'Verified runners-up'}</summary><p>{pt?'Não incluídos no total de títulos.':'Not included in the title total.'}</p><ul>{runners.map(r=><li key={r.achievementKey}><CompetitionName>{r.competitionName}</CompetitionName> · {r.edition}</li>)}</ul></details>}
  </section>
}
