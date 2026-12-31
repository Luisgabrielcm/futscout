import { CompetitionName } from '../../../../components/CompetitionIdentity'
import { clubResultsCount } from '../../../../../lib/i18n/clubExperience'
import { PageTrail } from '../../../../components/PageNavigation'
import { notFound } from "next/navigation"
import { localizedHref, t } from "../../../../../lib/i18n"
import { requireLocale } from "../../../../../lib/i18n/server"
import { localizedMetadata } from "../../../../../lib/i18n/metadata"
import { directoryHref, parseDirectoryParams } from "../../../../../lib/directoryCatalogParams"
import type { CatalogSearchParams } from "../../../../../lib/playerCatalogParams"
import { getClubs } from "../../../../../services/clubService"
import { getCatalogueClubGroup } from "../../../../../services/leagueService"
import { ClubCard, DirectoryNav, DirectorySearch, DirectoryPagination } from "../../../../components/DirectoryCatalog"
import LeagueLogo from "../../../../components/LeagueLogo"

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<CatalogSearchParams> }

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const route = await params, locale = requireLocale(route.locale)
  const group = await getCatalogueClubGroup(route.slug, "GAME", locale)
  return localizedMetadata(locale, `/clubes/grupos/${encodeURIComponent(route.slug)}`,
    group?.name ?? t(locale, "Clubes"), !group)
}

export default async function CatalogueClubGroupPage({ params, searchParams }: Props) {
  const route = await params, locale = requireLocale(route.locale), parsed = parseDirectoryParams(await searchParams)
  const input = { ...parsed, membershipContext: parsed.membershipContext ?? "GAME" as const }
  const group = await getCatalogueClubGroup(route.slug, input.membershipContext, locale)
  if (!group) notFound()
  const result = await getClubs(input, { catalogGroup: group.slug })
  const path = localizedHref(locale, `/clubes/grupos/${encodeURIComponent(group.slug)}`)
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale} />
    <PageTrail items={[{label:t(locale,'Ligas'),href:directoryHref(localizedHref(locale,'/ligas'),{membershipContext:input.membershipContext})},{label:group.name}]}
      fallbackHref={directoryHref(localizedHref(locale,'/ligas'),{membershipContext:input.membershipContext})} />
    <header className="playersPageHeader">
      <span>DATABASE</span>
      <div className="directoryHeader"><LeagueLogo locale={locale} name={group.name} asset={group.asset} size="large" /><h1><CompetitionName>{group.name}</CompetitionName></h1></div>
      <p>{group.notice}</p>
    </header>
    <DirectorySearch locale={locale} key={directoryHref(path, input)} action={path} {...input} showSort />
    <p className="playersResultsSummary">{clubResultsCount(locale, result.total)}</p>
    {result.clubs.length ? <div className="directoryGrid">{result.clubs.map(club =>
      <ClubCard locale={locale} key={club.id} club={club} membershipContext={input.membershipContext} />)}</div>
      : <p className="playersEmpty">{t(locale, "Nenhum clube encontrado para esta busca.")}</p>}
    <DirectoryPagination locale={locale} {...result} label={t(locale, "Paginação de clubes")}
      href={page => directoryHref(path, { ...input, page })} />
  </main>
}
