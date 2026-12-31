import type { ComparisonIdentity } from '../../lib/comparisonFlow'
import type { ComparisonContext } from '../../lib/comparisonNavigation'
import type { Locale } from '../../lib/i18n'
import { displayPosition } from '../../lib/i18n/presentation'
import PlayerImage from './PlayerImage'
import ClubBadge from './ClubBadge'
import PlayerNationalityFlags from './PlayerNationalityFlags'
import styles from './ComparisonFlow.module.css'

export default function ComparisonPlayerIdentity({ player, locale, context, compact = false, summary = false }: {
  player: ComparisonIdentity; locale: Locale; context: ComparisonContext; compact?: boolean; summary?: boolean
}) {
  return <div className={compact ? styles.compactIdentity : styles.identity}>
    <PlayerImage locale={locale} src={player.image} alt={player.name} width={compact ? 36 : 72} height={compact ? 36 : 72}
      className={compact ? styles.smallPhoto : styles.photo} fallbackClassName={compact ? styles.smallPhoto : styles.photo} />
    <div><strong>{player.name}</strong>{!compact && <>
      <PlayerNationalityFlags locale={locale} primary={player.nationality} confirmedAdditional={player.additionalNationalities} additionalSources={player.additionalSources} context={context} />
      <div className={styles.club}>{player.club ? <><ClubBadge locale={locale} name={player.club} src={player.clubImageUrl}
        size="small" /><span>{player.club}</span></> : <span>{locale === 'pt' ? 'Clube não informado' : 'Club unavailable'}</span>}</div>
      <p>{[player.position, ...player.secondaryPositions].filter((value, index, all) => all.indexOf(value) === index).map(value => displayPosition(value, locale)).join(' · ')}
        {!summary && <>{' · '}{player.age === null ? (locale === 'pt' ? 'Idade não informada' : 'Age unavailable') : `${player.age} ${locale === 'pt' ? 'anos' : 'years'}`}
        {context === 'GAME' && player.overall !== null && <> · OVR EA {player.overall}</>}</>}</p>
    </>}</div>
  </div>
}
