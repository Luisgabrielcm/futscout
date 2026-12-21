import { t, localizedHref } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { getClubs } from "../../../services/clubService"
import { getLeagues } from "../../../services/playerService"
import { directoryHref, parseDirectoryParams } from "../../../lib/directoryCatalogParams"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"
import { ClubCard, DirectoryNav, DirectoryPagination, DirectorySearch } from "../../components/DirectoryCatalog"
import Link from "next/link"
import { selectedEaCatalog } from "../../../lib/selectedEaCatalog.server"
import { REST_OF_WORLD_SLUG, restOfWorldClubIds, restOfWorldName } from "../../../lib/restOfWorldGame"


export default async function ClubsPage({ searchParams, params: routeParams }: { searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const params = parseDirectoryParams(await searchParams)
  const [result, leagues] = await Promise.all([getClubs(params), getLeagues()])
  const restOfWorld = params.membershipContext !== "REAL" && restOfWorldClubIds(selectedEaCatalog())
  const groupName = restOfWorldName(locale)
  const isRestOfWorld = Boolean(restOfWorld && params.league === REST_OF_WORLD_SLUG)
  const groupOption = { id: REST_OF_WORLD_SLUG, slug: REST_OF_WORLD_SLUG, name: groupName }
  const clubsPath = localizedHref(locale, "/clubes")
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale}>
      {restOfWorld && <Link aria-current={isRestOfWorld ? "page" : undefined}
        href={directoryHref(clubsPath, { league: REST_OF_WORLD_SLUG, membershipContext: "GAME" })}>{groupName}</Link>}
    </DirectoryNav>
    <header className="playersPageHeader">
      <span>DATABASE</span><h1>{isRestOfWorld ? groupName : t(locale, "Clubes")}</h1>
      {!isRestOfWorld && <p>{t(locale, "Explore clubes, ligas e os jogadores cadastrados no FutScout.")}</p>}
    </header>
    <DirectorySearch locale={locale} key={directoryHref(clubsPath, params)} action={clubsPath}
      {...params} leagues={restOfWorld ? [groupOption, ...leagues] : leagues} />
    <p className="playersResultsSummary">{result.total} {t(locale, "clubes encontrados")}</p>
    {result.clubs.length
      ? <div className="directoryGrid">{result.clubs.map((club) => <ClubCard locale={locale} key={club.id}
          club={isRestOfWorld ? { ...club, league: { name: groupName } } : club}
          membershipContext={isRestOfWorld ? "GAME" : params.membershipContext} />)}</div>
      : <p className="playersEmpty">{t(locale, "Nenhum clube encontrado para esta busca.")}</p>}
    <DirectoryPagination locale={locale} {...result} label={t(locale, "Paginação de clubes")}
      href={(page) => directoryHref(localizedHref(locale, "/clubes"), { ...params, page })} />
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/clubes", t(locale, "Clubes"), false)
}
