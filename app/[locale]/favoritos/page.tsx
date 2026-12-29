import { t } from "../../../lib/i18n"
import { redirect } from "next/navigation"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { DirectoryNav } from "../../components/DirectoryCatalog"
import FavoritesView from "../../components/FavoritesView"
import PlayerCard from "../../components/PlayerCard"
import { getContextualSelectedPlayers } from "../../../services/playerSelectionService"
import { gameFavoritesCatalog, gameFavoritesHref } from "../../../lib/favoritesNavigation"
import { favoriteListIntent, withFavoriteList } from "../../../lib/favoriteListNavigation"
import { FAVORITES_LIMIT, parsePlayersParam } from "../../../lib/playerSelections"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"


export default async function FavoritesPage({ searchParams, params: routeParams }: { searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const query = await searchParams
  const slugs = parsePlayersParam(query.players,FAVORITES_LIMIT)
  const context = "GAME"
  const catalog = gameFavoritesCatalog(query.catalog)
  const listId = favoriteListIntent(query.list)
  if (query.context !== "GAME" || !catalog && query.catalog) {
    redirect(gameFavoritesHref(locale, slugs, listId, catalog))
  }
  const players = await getContextualSelectedPlayers(slugs,FAVORITES_LIMIT,locale,context)
  return <main className="playersPage directoryPage">
    <DirectoryNav locale={locale} />
    <header className="playersPageHeader"><h1>{t(locale, "Favoritos")}</h1>
      <p>{t(locale, "favoritesIntro")}</p>
    </header>
    <FavoritesView locale={locale} requested={slugs} availableSlugs={players.map(player => player.slug)}
      context={context} listId={listId} catalog={catalog}>
      {players.map(player => <PlayerCard locale={locale} key={player.id} {...player} catalogContext={withFavoriteList(catalog, listId)} transferContext={context} />)}
    </FavoritesView>
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/favoritos", t(locale, "Favoritos"), true)
}
