import { localizedHref, type Locale } from "./i18n"
import { playerCatalogQuery, type GetPlayersParams } from "./playerCatalogParams"
import { getCountryFlag } from "./countryFlags"
import { REST_OF_WORLD_SLUG } from "./restOfWorldGame"
import { catalogFavoriteList, withFavoriteList } from "./favoriteListNavigation"
export { displayNationality as countryName } from "./i18n/countries"

export function entityHref(locale: Locale, entity: "clubes" | "ligas" | "jogadores" | "selecoes", slug?: string | null) {
  return slug?.trim() ? localizedHref(locale, `/${entity}/${encodeURIComponent(slug)}`) : null
}

// A league card opens its club directory in the same membership context.
export function leagueClubsHref(locale: Locale, slug?: string | null, context: PlayerNationalityContext = "GAME") {
  const href = entityHref(locale, "ligas", slug)
  if (!href) return null
  const query = new URLSearchParams({ membershipContext: context })
  if (context === "GAME" && slug === REST_OF_WORLD_SLUG) {
    query.set("league", slug)
    return `${localizedHref(locale, "/clubes")}?${query}`
  }
  return `${href}?${query}#clubes`
}

export function relatedPlayersHref(locale: Locale, filters: GetPlayersParams, listContext?: unknown) {
  const query = withFavoriteList(playerCatalogQuery(filters), catalogFavoriteList(listContext, filters.membershipContext ?? "GAME"))
  return localizedHref(locale, `/jogadores${query ? `?${query}` : ""}`)
}

// Carry only canonical public catalog parameters, never a return URL or origin.
export function playerCatalogContext(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value
  if (typeof first !== "string" || first.length > 4000) return ""
  const query = new URLSearchParams(first)
  const filters = Object.fromEntries([...query.keys()].map(key => [key, query.getAll(key)]))
  return playerCatalogQuery(filters)
}

export function playerCatalogReturnHref(locale: Locale, context?: unknown) {
  const query = withFavoriteList(playerCatalogContext(context), catalogFavoriteList(context))
  return localizedHref(locale, `/jogadores${query ? `?${query}` : ""}`)
}

export function playerProfileHref(locale: Locale, slug: string, context?: unknown, view: "ea" | "real" = "ea") {
  const query = playerCatalogContext(context)
  const params = new URLSearchParams(query ? { catalog: query } : {})
  const list = catalogFavoriteList(context)
  if (list !== undefined) params.set("list", list ?? "")
  const suffix = params.size ? `?${params}` : ""
  return localizedHref(locale, `/jogadores/${encodeURIComponent(slug)}${view === "real" ? "/vida-real" : ""}${suffix}`)
}

// Identity for a derived directory, NOT an official national-team ID.
// Known country aliases share the existing flag registry; unknown names stay distinct.
export function nationalityKey(name: string | null) {
  if (!name?.trim() || ["não informada", "não informado", "unknown", "n/a"].includes(name.trim().toLowerCase())) return ""
  return getCountryFlag(name)?.code.toLowerCase() ?? name.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}

export type PlayerNationalityContext = "GAME" | "REAL"

export function nationalityHref(locale: Locale, name: string | null, context?: PlayerNationalityContext, verifiedCode?: string) {
  const href = entityHref(locale, "selecoes", nationalityKey(verifiedCode ?? name))
  return href && context ? `${href}?${countryCatalogQuery(context)}` : href
}

export function nationalTeamHref(locale: Locale, name: string, context: PlayerNationalityContext, teamId: string, verifiedCode?: string) {
  const href = entityHref(locale, "selecoes", nationalityKey(verifiedCode ?? name))
  const team = context === "REAL" ? "real" : /^\d{1,12}$/.test(teamId) ? teamId : null
  return href && team ? `${href}?${countryCatalogQuery(context, team)}` : null
}

export function countryCatalogQuery(context: PlayerNationalityContext, team?: string, params?: GetPlayersParams) {
  const query = new URLSearchParams(playerCatalogQuery({ ...params, membershipContext: context, economicContext: context }))
  if (team) query.set("squad", team)
  return query.toString()
}
