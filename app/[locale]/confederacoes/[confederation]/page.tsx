import { notFound } from 'next/navigation'
import { requireLocale } from '../../../../lib/i18n/server'
import { localizedMetadata } from '../../../../lib/i18n/metadata'
import { GAME_CONFEDERATIONS, gameConfederationHref, filterGameNationalTeams } from '../../../../lib/gameNationalDirectory'
import { confederationText as text } from '../../../../lib/i18n/gameConfederations'
import { getGameConfederations } from '../../../../services/gameConfederations.server'
import { DirectoryPagination } from '../../../components/DirectoryCatalog'
import { CountryDirectoryLink, GameConfederationBreadcrumb, GameNationalTeamCard } from '../../../components/GameConfederations'
type Props = { params: Promise<{ locale: string; confederation: string }>; searchParams: Promise<{ search?: string | string[]; page?: string | string[] }> }
export async function generateMetadata({ params }: Pick<Props, 'params'>) {
  const { locale: value, confederation } = await params, locale = requireLocale(value), group = GAME_CONFEDERATIONS.find(c => c.slug === confederation)
  return localizedMetadata(locale, '/confederacoes/' + confederation, group?.name, !group)
}
export default async function ConfederationPage({ params, searchParams }: Props) {
  const { locale: value, confederation } = await params, locale = requireLocale(value), group = GAME_CONFEDERATIONS.find(c => c.slug === confederation)
  if (!group) notFound()
  const query = await searchParams, directory = getGameConfederations(), search = typeof query.search === 'string' ? query.search.slice(0, 200) : ''
  const results = filterGameNationalTeams(directory.teams.filter(t => t.confederation === group.slug), search, locale)
  const pageSize = 24, totalPages = Math.max(1, Math.ceil(results.length / pageSize)), page = Math.min(totalPages, Math.max(1, /^\d{1,4}$/.test(String(query.page)) ? Number(query.page) : 1))
  const path = gameConfederationHref(locale, group.slug)
  return <main className="playersPage directoryPage"><GameConfederationBreadcrumb locale={locale} confederation={group.name} />
    <header className="playersPageHeader"><span className="sectionEyebrow">Game</span><h1>{group.name}</h1><p>{text(locale, 'notice')}</p></header>
    <CountryDirectoryLink locale={locale} />
    {!directory.available ? <p className="playersEmpty">{text(locale, 'missing')}</p> : <>
      <form action={path} method="get" className="directoryFilters"><label>{text(locale, 'search')}<input name="search" type="search" maxLength={200} defaultValue={search} /></label>
        <button type="submit" className="uiButton uiButtonPrimary">{text(locale, 'search')}</button></form>
      <p role="status">{results.length} {text(locale, results.length === 1 ? 'team' : 'teams')}</p>
      <div className="directoryGrid">{results.slice((page - 1) * pageSize, page * pageSize).map(team => <GameNationalTeamCard key={team.eaTeamId} locale={locale} team={team} />)}</div>
      {!results.length && <p className="playersEmpty">{text(locale, 'noTeams')}</p>}
      <DirectoryPagination locale={locale} page={page} totalPages={totalPages} label={text(locale, 'teams')}
        href={next => `${path}?${new URLSearchParams({ search, page: String(next) })}`} />
    </>}
  </main>
}
