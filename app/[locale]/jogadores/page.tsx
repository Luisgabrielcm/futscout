import { t, localizedHref, localeTags, type Locale } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { Suspense } from "react"
import { getPlayers,resolvePlayerSearchParams } from "../../../services/playerService"
import { getSearchOptionSeed } from '../../../services/playerSearchOptions.server'
import { publicReadVersion } from '../../../services/publicReadProjection.server'
import { parsePlayerCatalogParams, playerCatalogQuery, type CatalogSearchParams } from "../../../lib/playerCatalogParams"
import PlayersSearch from "../../components/PlayersSearch"
import CatalogViews from "../../components/CatalogViews"
import CatalogPlayerList from "../../components/CatalogPlayerList"
import CatalogPlayerCards from "../../components/CatalogPlayerCards"
import CatalogPagination from "../../components/CatalogPagination"
import FavoriteListDestination from "../../components/FavoriteListDestination"
import { favoriteListIntent, withFavoriteList } from "../../../lib/favoriteListNavigation"

type PlayersPageProps = { params?: Promise<{ locale: string }>; searchParams: Promise<CatalogSearchParams> }

// Keep the detail route's existence check independent of the listing's loading state.
export default async function PlayersPage(props: PlayersPageProps) {
  const locale = requireLocale((await props.params)?.locale ?? "pt")
  return (
    <Suspense fallback={<main className="playersPage" aria-busy="true"><div className="playersEmpty" role="status">{t(locale, "Carregando jogadores…")}</div></main>}>
      <PlayersResults {...props} locale={locale} />
    </Suspense>
  )
}

async function PlayersResults({ searchParams, locale = "pt" }: PlayersPageProps & { locale?: Locale }) {
  const incoming = await searchParams
  const { economicContext, ...parsed } = parsePlayerCatalogParams(incoming)
  const params = await resolvePlayerSearchParams({ ...parsed, membershipContext: parsed.membershipContext ?? economicContext })
  const context = params.membershipContext ?? "GAME"
  const [result, optionSeed, revision] = await Promise.all([
    getPlayers({ ...params, pageSize: 24 }, { locale, publicSearch: true }),
    getSearchOptionSeed(context, params),
    publicReadVersion(),
  ])
  const listId = favoriteListIntent(incoming.list, economicContext === "REAL" ? "REAL" : context)
  const query = withFavoriteList(playerCatalogQuery(params), listId)
  function createPageHref(page: number) {
    const suffix = withFavoriteList(playerCatalogQuery({ ...params, page }), listId)
    const path = localizedHref(locale, "/jogadores")
    return suffix ? `${path}?${suffix}` : path
  }

  return (
    <main className="playersPage playerSearchPage">
      <header className="playersPageHeader"><h1>{t(locale, "Jogadores")}</h1></header>
      <FavoriteListDestination locale={locale} listId={listId} catalog={playerCatalogQuery(params)} />
      <PlayersSearch locale={locale} key={query} applied={params} favoriteListId={listId} playerCount={result.players.length} total={result.total} optionSeed={optionSeed} revision={revision}>
        <CatalogViews locale={locale} cards={<CatalogPlayerCards locale={locale} players={result.players} catalogContext={query} />} list={<CatalogPlayerList locale={locale} players={result.players} applied={params} catalogContext={query} />} />
      </PlayersSearch>
      <div className="playersResultsSummary">
        <strong>{result.total.toLocaleString(localeTags[locale])}</strong>{" "}
        {result.total === 1 ? t(locale, "jogador encontrado") : t(locale, "jogadores encontrados")}
      </div>
      <CatalogPagination locale={locale} {...result} href={createPageHref} label={t(locale, "Paginação de jogadores")} />
    </main>
  )
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/jogadores", t(locale, "Jogadores"), false)
}
