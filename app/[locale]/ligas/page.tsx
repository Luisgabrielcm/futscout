import { t, localizedHref } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { getGameCareerLeagueCatalog, getLeagueCatalog } from "../../../services/leagueService"
import { directoryHref, parseDirectoryParams } from "../../../lib/directoryCatalogParams"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"
import { DirectoryNav, DirectoryPagination, DirectorySearch, LeagueCard } from "../../components/DirectoryCatalog"


export default async function LeaguesPage({ searchParams, params: routeParams }: { searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const parsed = parseDirectoryParams(await searchParams)
  const params = { ...parsed, membershipContext: parsed.membershipContext ?? "GAME" as const }
  const result = params.membershipContext === "GAME" ? await getGameCareerLeagueCatalog(params, locale) : await getLeagueCatalog(params, locale)
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale} />
    <header className="playersPageHeader">
      <span>DATABASE</span><h1>{t(locale, "Ligas")}</h1>
      <p>{t(locale, "Explore ligas e agrupamentos de clubes do catálogo EA FC.")}</p>
    </header>
    <DirectorySearch locale={locale} key={directoryHref(localizedHref(locale, "/ligas"), params)} action={localizedHref(locale, "/ligas")} {...params} />
    <p className="playersResultsSummary">{result.total} {t(locale, result.total === 1 ? "categoria encontrada" : "categorias encontradas")}</p>
    {result.leagues.length
      ? <div className="directoryGrid">{result.leagues.map((league) => <LeagueCard locale={locale} key={league.id} league={league}
          membershipContext={params.membershipContext}
          href={league.catalogGroup ? directoryHref(localizedHref(locale, `/clubes/grupos/${encodeURIComponent(league.catalogGroup)}`), { membershipContext: params.membershipContext }) : undefined} />)}</div>
      : <p className="playersEmpty">{t(locale, "Nenhuma liga encontrada para esta busca.")}</p>}
    <DirectoryPagination locale={locale} {...result} label={t(locale, "Paginação de ligas")}
      href={(page) => directoryHref(localizedHref(locale, "/ligas"), { ...params, page })} />
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/ligas", t(locale, "Ligas"), false)
}
