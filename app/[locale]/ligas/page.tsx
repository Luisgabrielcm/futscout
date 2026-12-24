import { t, localizedHref } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { getGameCareerLeagueCatalog, getLeagueCatalog } from "../../../services/leagueService"
import { directoryHref, parseDirectoryParams } from "../../../lib/directoryCatalogParams"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"
import { DirectoryNav, DirectoryPagination, DirectorySearch, LeagueCard } from "../../components/DirectoryCatalog"
import { REST_OF_WORLD_SLUG } from "../../../lib/restOfWorldGame"


export default async function LeaguesPage({ searchParams, params: routeParams }: { searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const parsed = parseDirectoryParams(await searchParams)
  const params = { ...parsed, membershipContext: parsed.membershipContext ?? "GAME" as const }
  const result = params.membershipContext === "GAME" ? await getGameCareerLeagueCatalog(params, locale) : await getLeagueCatalog(params)
  const restOfWorldHref = directoryHref(localizedHref(locale, "/clubes"), {
    league: REST_OF_WORLD_SLUG, membershipContext: "GAME",
  })
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale} />
    <header className="playersPageHeader">
      <span>DATABASE</span><h1>{t(locale, "Ligas")}</h1>
      <p>{t(locale, "Conheça as ligas e explore seus clubes e jogadores.")}</p>
    </header>
    <DirectorySearch locale={locale} key={directoryHref(localizedHref(locale, "/ligas"), params)} action={localizedHref(locale, "/ligas")} {...params} />
    <p className="playersResultsSummary">{result.total} {t(locale, "ligas encontradas")}</p>
    {result.leagues.length
      ? <div className="directoryGrid">{result.leagues.map((league) => <LeagueCard locale={locale} key={league.id} league={league}
          membershipContext={params.membershipContext}
          href={params.membershipContext === "GAME" && league.slug === REST_OF_WORLD_SLUG ? restOfWorldHref : undefined} />)}</div>
      : <p className="playersEmpty">{t(locale, "Nenhuma liga encontrada para esta busca.")}</p>}
    <DirectoryPagination locale={locale} {...result} label={t(locale, "Paginação de ligas")}
      href={(page) => directoryHref(localizedHref(locale, "/ligas"), { ...params, page })} />
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/ligas", t(locale, "Ligas"), false)
}
