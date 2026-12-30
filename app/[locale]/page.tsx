import Link from 'next/link'
import {connection} from 'next/server'
import {Suspense} from 'react'
import {localizedHref,t,type Locale} from '../../lib/i18n'
import {requireLocale} from '../../lib/i18n/server'
import {localizedMetadata} from '../../lib/i18n/metadata'
import {homeText} from '../../lib/i18n/home'
import {leagueClubsHref} from '../../lib/connectedNavigation'
import {getHomeDiscovery} from '../../services/homeDiscovery.server'
import HomeSearch from '../components/HomeSearch'
import PlayerCollection from '../components/PlayerCollection'
import ClubBadge from '../components/ClubBadge'
import LeagueLogo from '../components/LeagueLogo'
import {CompetitionName} from '../components/CompetitionIdentity'
import HomeRankings from '../components/HomeRankings'
import styles from '../components/HomeDiscovery.module.css'

export default async function Home({params}:{params?:Promise<{locale:string}>}) {
  const locale=requireLocale((await params)?.locale??'pt')
  await connection()
  return <main className={`homePage ${styles.page}`}>
    <header className={styles.intro}>
      <h1>{homeText(locale,'title')}</h1>
      <p>{homeText(locale,'subtitle')}</p>
      <HomeSearch locale={locale}/>
    </header>
    <Suspense fallback={null}><HomeDiscoveryContent locale={locale}/></Suspense>
    <footer className="mutedText"><Link href={localizedHref(locale,'/creditos')} prefetch={false}>
      {locale==='pt'?'Créditos e licenças':'Credits and licences'}
    </Link></footer>
  </main>
}

async function HomeDiscoveryContent({locale}:{locale:Locale}) {
  const data=await getHomeDiscovery(locale)
  return <>
    <section aria-labelledby="home-featured-title">
      <div className={styles.sectionHeader}>
        <h2 id="home-featured-title">{locale==='pt'?'Jogadores em destaque':'Featured players'}</h2>
        <Link href={localizedHref(locale,'/jogadores?membershipContext=GAME')} prefetch={false}>{homeText(locale,'all')}</Link>
      </div>
      {data.featured.length===0&&<p className="playersEmpty">{t(locale,'Nenhum jogador em destaque disponível no momento. Explore o catálogo ou tente novamente mais tarde.')}</p>}
      <PlayerCollection locale={locale} players={data.featured} catalog="membershipContext=GAME" cardsClassName={styles.featureGrid}/>
    </section>
    <div className={`${styles.split} ${styles.brandsSplit}`}>
      <section aria-labelledby="home-clubs-title">
        <div className={styles.sectionHeader}><h2 id="home-clubs-title">{homeText(locale,'clubs')}</h2>
          <Link href={localizedHref(locale,'/clubes?membershipContext=GAME')} prefetch={false}>{homeText(locale,'all')}</Link></div>
        <div className={styles.clubGrid}>{data.clubs.map(club=><Link key={club.id} className={styles.brandLink} prefetch={false}
          href={localizedHref(locale,`/clubes/${encodeURIComponent(club.slug)}?membershipContext=GAME`)}>
          <span className={styles.logoFrame}><ClubBadge locale={locale} name={club.name} src={club.imageUrl} asset={club.asset} size="large"/></span>
          <span>{club.name}</span>
        </Link>)}</div>
      </section>
      <section aria-labelledby="home-leagues-title">
        <div className={styles.sectionHeader}><h2 id="home-leagues-title">{homeText(locale,'competitions')}</h2>
          <Link href={localizedHref(locale,'/ligas?membershipContext=GAME')} prefetch={false}>{homeText(locale,'all')}</Link></div>
        <div className={styles.leagueGrid}>{data.leagues.map(league=><Link key={league.id} className={styles.brandLink} prefetch={false}
          href={leagueClubsHref(locale,league.slug,'GAME')!}>
          <span className={styles.logoFrame}><LeagueLogo locale={locale} name={league.name} asset={league.asset}/></span>
          <CompetitionName>{league.name}</CompetitionName>
        </Link>)}</div>
      </section>
    </div>
    <div className={styles.split}>
      <HomeRankings locale={locale} players={data.rankings}/>
      <section aria-labelledby="home-challenges-title">
        <div className={styles.sectionHeader}><h2 id="home-challenges-title">{homeText(locale,'challenges')}</h2></div>
        <ul className={styles.challengeList}>{data.challenges.map(({club,label})=><li key={club.id}>
          <Link className={styles.challenge} href={localizedHref(locale,`/clubes/${encodeURIComponent(club.slug)}?membershipContext=GAME`)} prefetch={false}>
            <ClubBadge locale={locale} name={club.name} src={club.imageUrl} asset={club.asset} size="medium"/>
            <span className={styles.challengeText}><strong>{club.name}</strong><span>{homeText(locale,label)}</span></span>
            <span className={styles.challengeArrow} aria-hidden="true">›</span>
          </Link>
        </li>)}</ul>
      </section>
    </div>
  </>
}
export async function generateMetadata({params}:{params?:Promise<{locale:string}>}) {
  const locale=requireLocale((await params)?.locale??'pt')
  return localizedMetadata(locale,'/',undefined,false)
}
