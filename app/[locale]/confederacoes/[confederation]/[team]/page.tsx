import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireLocale } from '../../../../../lib/i18n/server'
import { localizedMetadata } from '../../../../../lib/i18n/metadata'
import { confederationText as text } from '../../../../../lib/i18n/gameConfederations'
import { displayNationality } from '../../../../../lib/i18n/countries'
import { countryCatalogQuery, nationalityHref } from '../../../../../lib/connectedNavigation'
import type { CatalogSearchParams } from '../../../../../lib/playerCatalogParams'
import { getGameConfederations, getGameConfederationCallup } from '../../../../../services/gameConfederations.server'
import { getCountry } from '../../../../../services/countryService'
import { DirectoryPagination } from '../../../../components/DirectoryCatalog'
import { GameConfederationBreadcrumb } from '../../../../components/GameConfederations'
import CountryFlag from '../../../../components/CountryFlag'
import { SquadSort, SquadList } from '../../../../components/ClubExperience'
type Props = { params: Promise<{ locale: string; confederation: string; team: string }>; searchParams: Promise<CatalogSearchParams> }
export async function generateMetadata({ params }: Pick<Props, 'params'>) {
  const { locale: value, confederation, team } = await params, locale = requireLocale(value)
  const row = getGameConfederations().teams.find(t => t.confederation === confederation && t.eaTeamId === team)
  return localizedMetadata(locale, `/confederacoes/${confederation}/${team}`, row ? `${displayNationality(row.name, locale)} · ${text(locale, 'callup')}` : text(locale, 'unavailable'), !row)
}
export default async function NationalCallupPage({ params, searchParams }: Props) {
  const { locale: value, confederation, team } = await params, locale = requireLocale(value)
  const result = await getGameConfederationCallup(confederation, team, await searchParams, locale)
  if (!result) notFound()
  const { team: national, filters, roster, available, status } = result, country = await getCountry(national.countryKey)
  const path = `/${locale}/confederacoes/${confederation}/${team}`
  const sortQuery = new URLSearchParams(countryCatalogQuery('GAME', undefined, filters))
  for (const key of ['search', 'sort', 'page']) sortQuery.delete(key)
  return <main className="playersPage directoryPage"><GameConfederationBreadcrumb locale={locale} confederation={confederation.toUpperCase()} team={national} />
    <header className="playersPageHeader"><span className="sectionEyebrow">Game · {text(locale, 'callup')}</span>
      <h1><CountryFlag locale={locale} country={national.name} game /></h1><p>{text(locale, 'rosterNotice')}</p>
    </header>
    {country && <Link href={nationalityHref(locale, country.name, 'GAME')!} className="backButton" prefetch={false}>{text(locale, 'allCountries')}</Link>}
    <section className="profileSection" aria-label={text(locale, 'callup')}>
      <h2>{text(locale, status === 'COMPLETE' ? 'complete' : status === 'PARTIAL' ? 'partial' : 'unavailable')}</h2>
      <p>{available}/{national.nativeCount} {text(locale, 'available')} · {national.confirmedCount} {text(locale, 'native')}</p>
      {status !== 'COMPLETE' && <p>{text(locale, 'partialNotice')}</p>}
    </section>
    <SquadSort locale={locale} {...filters} query={sortQuery} />
    <p role="status">{roster.total} {text(locale, 'found')}</p>
    <SquadList locale={locale} players={roster.players} catalog={countryCatalogQuery('GAME', undefined, filters)} />
    <DirectoryPagination locale={locale} {...roster} label={text(locale, 'found')} href={page => `${path}?${countryCatalogQuery('GAME', undefined, { ...filters, page })}`} />
  </main>
}
