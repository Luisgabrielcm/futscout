import { getPlayerNavigationPage } from "./playerService"
import { playerCatalogContext } from "../lib/connectedNavigation"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../lib/playerCatalogParams"
import type { Locale } from "../lib/i18n"

// At most the current 24-result page plus one page at each boundary.
// A changed dataset never falls back to an unrelated ordering.
export async function getCatalogNeighbours(slug: string, context: string, locale: Locale) {
  const canonical = playerCatalogContext(context)
  if (!canonical && context !== "page=1") return null
  const params = parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(canonical)))
  const current = await getPlayerNavigationPage({ ...params, pageSize: 24 }, locale)
  const index = current.slugs.indexOf(slug)
  if (index < 0) return null
  async function neighbour(direction: -1 | 1) {
    const local = current.slugs[index + direction]
    if (local) return { slug: local, context: canonical || "page=1" }
    const page = params.page + direction
    if (page < 1 || page > current.totalPages) return null
    const result = await getPlayerNavigationPage({ ...params, page, pageSize: 24 }, locale)
    const player = direction === -1 ? result.slugs.at(-1) : result.slugs[0]
    return player ? { slug: player, context: playerCatalogQuery({ ...params, page }) || "page=1" } : null
  }
  const [previous, next] = await Promise.all([neighbour(-1), neighbour(1)])
  return { previous, next }
}
