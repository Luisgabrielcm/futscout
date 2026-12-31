import Link from 'next/link'
import type { SelectedPlayer } from '../../types/playerSelection'
import type { ComparisonContext } from '../../lib/comparisonNavigation'
import type { Locale } from '../../lib/i18n'
import { entityHref, playerProfileHref } from '../../lib/connectedNavigation'
import { displayPosition } from '../../lib/i18n/presentation'
import { profilePositionFamily } from '../../lib/profileRating'
import { confirmedEconomicFreeAgent } from '../../lib/publicEconomicOverlay'
import PlayerImage from './PlayerImage'
import ClubBadge from './ClubBadge'
import CompetitionIdentity from './CompetitionIdentity'
import PlayerNationalityFlags from './PlayerNationalityFlags'
import EaAvailability from './EaAvailability'
import styles from './ComparisonFlow.module.css'

/** Existing selected-player projection only; no extra reader or inferred assets. */
export default function ComparisonPlayerSummary({ player, locale, context, catalog }: {
  player: SelectedPlayer; locale: Locale; context: ComparisonContext; catalog?: string
}) {
  const free = confirmedEconomicFreeAgent(player, context)
  const club = free ? (locale === 'pt' ? 'Agente livre' : 'Free agent') : player.club
  const clubHref = !free && player.clubSlug ? entityHref(locale, 'clubes', player.clubSlug) + '?membershipContext=' + context : null
  return <div className={styles.identity}>
    <PlayerImage locale={locale} src={player.image} alt={player.name} width={160} height={160} className={styles.photo} fallbackClassName={styles.photo} />
    <div>
      <div className={styles.identityTitle}><PlayerNationalityFlags locale={locale} primary={player.nationality ?? null} confirmedAdditional={player.confirmedAdditionalNationalities}
        additionalSources={player.additionalNationalitySources} context={context} />
      <strong><Link href={playerProfileHref(locale, player.slug, catalog, context === 'REAL' ? 'real' : 'ea')} prefetch={false}>{player.name}</Link></strong></div>
      {club && <div className={styles.club}>{!free && <ClubBadge locale={locale} name={club} asset={player.clubAsset} src={player.clubImageUrl} size="small" />}
        {clubHref ? <Link href={clubHref} prefetch={false}>{club}</Link> : <span>{club}</span>}</div>}
      <p>{[...new Set([player.position, ...(player.secondaryPositions ?? []), ...(player.secondaryPosition ? [player.secondaryPosition] : [])])].map(position =>
        <span key={position} className="positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)} </span>)}
        {!free && player.clubShirtNumber !== undefined && <> · #{player.clubShirtNumber}</>}</p>
      {!free && player.league && <div className={styles.league}><CompetitionIdentity locale={locale} name={player.league} asset={player.leagueAsset}
        logoUrl={player.leagueLogoUrl} href={player.leagueSlug ? entityHref(locale, 'ligas', player.leagueSlug) + '?membershipContext=' + context : null} /></div>}
      {context === 'GAME' && <EaAvailability availability={player.eaAvailability} locale={locale} />}
    </div>
  </div>
}
