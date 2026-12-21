import { playerCatalogContext } from "./connectedNavigation"
import { localizedHref, type Locale } from "./i18n"
import { normalizePlayerSlugs } from "./playerSelections"

export type ComparisonContext = "GAME" | "REAL"
export const ALTERNATIVE_MODES = ["similar", "cheaper", "younger", "potential", "free"] as const
export type AlternativeMode = (typeof ALTERNATIVE_MODES)[number]

export function compareHref(locale: Locale, players: readonly string[], options: {
  context?: ComparisonContext; catalog?: string; query?: string; slot?: number; alternatives?: AlternativeMode
} = {}) {
  const query = new URLSearchParams({ players: normalizePlayerSlugs(players, 2).join(",") })
  const catalog = playerCatalogContext(options.catalog)
  if (catalog) query.set("catalog", catalog)
  if (options.context) query.set("context", options.context)
  if (options.query) query.set("q", options.query)
  if (options.slot === 1) query.set("slot", "1")
  if (options.alternatives && options.alternatives !== "similar") query.set("alternatives", options.alternatives)
  return localizedHref(locale, "/comparar?" + query)
}

export function replaceComparisonPlayer(slugs: readonly string[], index: number, slug: string) {
  if (slugs.includes(slug)) return [...slugs]
  const next = [...slugs]
  next[Math.min(index, next.length)] = slug
  return normalizePlayerSlugs(next, 2)
}
