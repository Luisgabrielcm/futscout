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
import { gameCareerLeagues } from "../../../lib/gameCareerClubDirectory"
import { publishedGameBrand } from "../../../lib/sharedCatalogueVisuals"
import LeagueLogo from "../../components/LeagueLogo"


export default async function ClubsPage({ searchParams, params: routeParams }: { searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const parsed = parseDirectoryParams(await searchParams)
  const params = { ...parsed, membershipContext: parsed.membershipContext ?? "GAME" as const }
  const isGame = params.membershipContext === "GAME"
  const snapshot = isGame ? selectedEaCatalog() : null
  const [result, leagues] = await Promise.all([
    getClubs(params, { careerDirectory: true }),
    isGame ? [...gameCareerLeagues(snapshot)].sort((a, b) => a.name.localeCompare(b.name, locale)) : getLeagues(),
  ])
  const restOfWorld = restOfWorldClubIds(snapshot)
  const groupName = restOfWorldName(locale)
  const isRestOfWorld = Boolean(restOfWorld && params.league === REST_OF_WORLD_SLUG)
  const groupAsset = isRestOfWorld ? publishedGameBrand("league", REST_OF_WORLD_SLUG, "76") : null
  const groupOption = { id: REST_OF_WORLD_SLUG, slug: REST_OF_WORLD_SLUG, name: groupName }
  const leagueOptions = restOfWorld ? [groupOption, ...leagues] : leagues
  const selectedLeague = !isGame || leagueOptions.some(option => option.slug === params.league) ? params.league : undefined
  const clubsPath = localizedHref(locale, "/clubes")
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale}>
      {restOfWorld && <Link aria-current={isRestOfWorld ? "page" : undefined}
        href={directoryHref(clubsPath, { league: REST_OF_WORLD_SLUG, membershipContext: "GAME" })}>{groupName}</Link>}
    </DirectoryNav>
    <header className="playersPageHeader">
      <span>DATABASE</span>
      {groupAsset ? <div className="directoryHeader">
        <LeagueLogo locale={locale} name={groupName} asset={groupAsset} size="large" />
        <h1>{groupName}</h1>
      </div> : <h1>{isRestOfWorld ? groupName : t(locale, "Clubes")}</h1>}
      {!isRestOfWorld && <p>{t(locale, "Explore clubes, ligas e os jogadores cadastrados no FutScout.")}</p>}
    </header>
    <DirectorySearch locale={locale} key={directoryHref(clubsPath, params)} action={clubsPath}
      {...params} league={selectedLeague} leagues={leagueOptions} />
    <p className="playersResultsSummary">{result.total} {t(locale, "clubes encontrados")}</p>
    {result.clubs.length
      ? <div className="directoryGrid">{result.clubs.map((club) => <ClubCard locale={locale} key={club.id}
          club={isRestOfWorld || club.isRestOfWorld ? { ...club, league: { name: groupName, asset: groupAsset } } : club}
          membershipContext={params.membershipContext} />)}</div>
      : <p className="playersEmpty">{t(locale, "Nenhum clube encontrado para esta busca.")}</p>}
    <DirectoryPagination locale={locale} {...result} label={t(locale, "Paginação de clubes")}
      href={(page) => directoryHref(localizedHref(locale, "/clubes"), { ...params, page })} />
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/clubes", t(locale, "Clubes"), false)
}
