'use client'
import {useId,useRef,useState} from 'react'
import Link from 'next/link'
import type {Locale} from '../../lib/i18n'
import {homeText} from '../../lib/i18n/home'
import type {HomeRankingPlayer} from '../../lib/homeDiscovery'
import {entityHref,playerProfileHref} from '../../lib/connectedNavigation'
import {formatCompactCurrency} from '../../utils/formatCurrency'
import PlayerImage from './PlayerImage'
import ClubBadge from './ClubBadge'
import styles from './HomeDiscovery.module.css'
const rankings=['overall','potential','market'] as const
type Ranking=typeof rankings[number]
export default function HomeRankings({locale,players}:{locale:Locale;players:Record<Ranking,HomeRankingPlayer[]>}) {
  const [ranking,setRanking]=useState<Ranking>('overall'),id=useId(),tabs=useRef<(HTMLButtonElement|null)[]>([])
  return <section aria-labelledby="home-rankings-title">
    <div className={styles.sectionHeader}><h2 id="home-rankings-title">{homeText(locale,'rankings')}</h2></div>
    <div className={styles.rankingTabs} role="tablist" aria-label={homeText(locale,'rankings')}>
      {rankings.map((key,index)=><button key={key} ref={el=>{tabs.current[index]=el}} type="button" role="tab"
        id={`${id}-${key}-tab`} aria-controls={`${id}-${key}-panel`} aria-selected={key===ranking} tabIndex={key===ranking?0:-1}
        onClick={()=>setRanking(key)} onKeyDown={event=>{
          const next=event.key==='ArrowRight'?(index+1)%3:event.key==='ArrowLeft'?(index+2)%3:event.key==='Home'?0:event.key==='End'?2:null
          if(next!==null){event.preventDefault();setRanking(rankings[next]);tabs.current[next]?.focus()}
        }}>{homeText(locale,key==='potential'?'potentialRank':key)}</button>)}
    </div>
    {rankings.map(key=><div key={key} role="tabpanel" hidden={key!==ranking} id={`${id}-${key}-panel`} aria-labelledby={`${id}-${key}-tab`} tabIndex={key===ranking?0:-1}>
      {key===ranking&&<ol className={styles.rankingList}>{players[key].map((player,index)=>{
        const clubHref=entityHref(locale,'clubes',player.club?.slug)
        const value=key==='overall'?player.baseOverall:key==='potential'?player.potential:player.marketValue
        return <li key={player.id} className={styles.rankingRow}>
          <span className={styles.rankNumber}>{index+1}</span>
          <Link prefetch={false} className={styles.rankPlayer} href={playerProfileHref(locale,player.slug,'membershipContext=GAME')}>
            <PlayerImage locale={locale} src={player.image} alt={player.name} width={36} height={36} loading="lazy" className={styles.rankPhoto}/><span>{player.name}</span>
          </Link>
          {player.club&&clubHref?<Link prefetch={false} className={styles.rankClub} href={`${clubHref}?membershipContext=GAME`}>
            <ClubBadge locale={locale} name={player.club.name} src={player.club.imageUrl} asset={player.club.asset} size="small"/><span>{player.club.name}</span>
          </Link>:<span className={styles.rankClub}>{player.club?.name??'—'}</span>}
          <strong className={styles.rankValue}>{value===null?'—':key==='market'?formatCompactCurrency(value,locale):value}</strong>
        </li>
      })}</ol>}
    </div>)}
  </section>
}
