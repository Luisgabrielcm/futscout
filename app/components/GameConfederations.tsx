import Link from 'next/link'
import { localizedHref, type Locale } from '../../lib/i18n'
import { confederationText as text } from '../../lib/i18n/gameConfederations'
import { displayNationality } from '../../lib/i18n/countries'
import { gameConfederationHref, gameNationalTeamHref, type GameNationalTeam } from '../../lib/gameNationalDirectory'
import CountryFlag from './CountryFlag'
import { PageTrail } from './PageNavigation'

export function GameConfederationBreadcrumb({ locale, confederation, team }: { locale: Locale; confederation?: string; team?: GameNationalTeam }) {
  return <PageTrail items={[{label:text(locale,'title'),href:gameConfederationHref(locale)},
    ...(confederation ? [{label:confederation,href:gameConfederationHref(locale,confederation.toLowerCase())}] : []),
    ...(team ? [{label:displayNationality(team.name,locale)}] : [])]}
    fallbackHref={team && confederation ? gameConfederationHref(locale,confederation.toLowerCase()) : confederation ? gameConfederationHref(locale) : localizedHref(locale,'/')} />
}
export function GameNationalTeamCard({ locale, team }: { locale: Locale; team: GameNationalTeam }) {
  return <Link className="directoryCard" href={gameNationalTeamHref(locale, team)} prefetch={false}>
    <h2><CountryFlag locale={locale} country={team.name} game /></h2>
    <p>{text(locale, 'callup')}</p><strong>{team.confirmedCount}/{team.nativeCount} {text(locale, 'native')}</strong>
    {team.confirmedCount < team.nativeCount && <p>{text(locale, team.confirmedCount ? 'partial' : 'unavailable')}</p>}
    <p className="mutedText">{text(locale, 'availability')}</p>
  </Link>
}
export function CountryDirectoryLink({ locale }: { locale: Locale }) {
  return <Link className="backButton" href={localizedHref(locale, '/selecoes?membershipContext=GAME')} prefetch={false}>{text(locale, 'countries')}</Link>
}
