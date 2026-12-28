import { localizedHref, type Locale } from "./i18n"
import { playerCatalogContext } from "./connectedNavigation"
import { playersHref } from "./playerSelections"
import { workspaceId } from "./scoutWorkspace"

// Do not carry Real filters into the Game-only favorites page. This only
// canonicalizes navigation; saved identities, lists and Real resume state stay put.
export function gameFavoritesCatalog(value: unknown) {
  const catalog = playerCatalogContext(value)
  const query = new URLSearchParams(catalog)
  return query.get("membershipContext") === "REAL" || query.get("economicContext") === "REAL" ? "" : catalog
}

export function gameFavoritesHref(locale: Locale, slugs: string[], list?: string, catalog?: string) {
  const [path, search] = playersHref("/favoritos", slugs).split("?")
  const query = new URLSearchParams(search)
  query.set("context", "GAME")
  const id = workspaceId(list), filters = gameFavoritesCatalog(catalog)
  if (id) query.set("list", id)
  if (filters) query.set("catalog", filters)
  return localizedHref(locale, path + "?" + query)
}
