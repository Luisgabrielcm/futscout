import { localizedHref, type Locale } from "./i18n"
import { playerCatalogContext } from "./connectedNavigation"
import { playersHref } from "./playerSelections"
import { workspaceId } from "./scoutWorkspace"
import { withFavoriteList } from "./favoriteListNavigation"

// Do not carry Real filters into the Game-only favorites page. This only
// canonicalizes navigation; saved identities, lists and Real resume state stay put.
export function gameFavoritesCatalog(value: unknown) {
  const catalog = playerCatalogContext(value)
  const query = new URLSearchParams(catalog)
  return query.get("membershipContext") === "REAL" || query.get("economicContext") === "REAL" ? "" : catalog
}

export function gameFavoritesHref(locale: Locale, slugs: string[], list?: string | null, catalog?: string) {
  const [path, search] = playersHref("/favoritos", slugs).split("?")
  const query = new URLSearchParams(search)
  query.set("context", "GAME")
  const id = workspaceId(list), filters = gameFavoritesCatalog(catalog)
  if (id) query.set("list", id)
  else if (list === null) query.set("list", "")
  if (filters) query.set("catalog", filters)
  return localizedHref(locale, path + "?" + query)
}

export function gameFavoritesExploreHref(locale: Locale, catalog?: string, list?: string | null) {
  const filters = gameFavoritesCatalog(catalog)
  const query = new URLSearchParams(filters)
  if (!query.has("membershipContext")) query.set("membershipContext", "GAME")
  return localizedHref(locale, "/jogadores?" + withFavoriteList(query.toString(), list))
}
