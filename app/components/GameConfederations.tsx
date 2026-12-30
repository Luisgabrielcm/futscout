import Link from 'next/link'
import { localizedHref, type Locale } from '../../lib/i18n'
import { confederationText as text } from '../../lib/i18n/gameConfederations'
import { displayNationality } from '../../lib/i18n/countries'
import { gameConfederationHref, gameNationalTeamHref, type GameNationalTeam } from '../../lib/gameNationalDirectory'
import CountryFlag from './CountryFlag'

export function GameConfederationBreadcrumb({ locale, confederation, team }: { locale: Locale; confederation?: string; team?: GameNationalTeam }) {
  return <>{confederation && <Link className="uiButton uiButtonSecondary" href={gameConfederationHref(locale)} prefetch={false}>
    <span aria-hidden="true">← </span>{text(locale, 'back')}
  </Link>}<nav className="entityBreadcrumb" aria-label={text(locale, 'title')}>
    <Link href={gameConfederationHref(locale)} prefetch={false}>{text(locale, 'title')}</Link>
    {confederation && <><span aria-hidden="true">›</span><Link href={gameConfederationHref(locale, confederation.toLowerCase())} prefetch={false}>{confederation}</Link></>}
    {team && <><span aria-hidden="true">›</span><span aria-current="page">{displayNationality(team.name, locale)}</span></>}
  </nav></>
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
