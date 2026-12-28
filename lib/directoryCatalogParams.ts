import { parsePlayerCatalogParams } from "./playerCatalogParams"

export type DirectoryInput = { search?: unknown; league?: unknown; country?: unknown; page?: unknown; sort?: unknown; membershipContext?: unknown }
export const CLUB_SORTS = ["name-asc", "name-desc", "best"] as const

// Reuse the catalog's validation; directory page size is fixed and not public.
export function parseDirectoryParams(input: DirectoryInput = {}) {
  const { search, league, page, membershipContext } = parsePlayerCatalogParams(input)
  const rawSort = Array.isArray(input.sort) ? input.sort[0] : input.sort
  const sort = CLUB_SORTS.find(value => value === rawSort) ?? "name-asc"
  const rawCountry = Array.isArray(input.country) ? input.country[0] : input.country
  const country = typeof rawCountry === 'string' && rawCountry.length <= 100 ? rawCountry.trim() || undefined : undefined
  return { search, league, ...(country ? {country} : {}), page, sort, pageSize: 24, membershipContext }
}

export function directoryHref(path: string, input: DirectoryInput = {}) {
  const { search, league, country, page, sort, membershipContext } = parseDirectoryParams(input)
  const query = new URLSearchParams()
  if (membershipContext) query.set("membershipContext", membershipContext)
  if (search) query.set("search", search)
  if (league) query.set("league", league)
  if (country) query.set("country", country)
  if (page > 1) query.set("page", String(page))
  if (sort !== "name-asc") query.set("sort", sort)
  return query.size ? `${path}?${query}` : path
}

export function directoryPagination(total: number, page: number) {
  return { total, page, pageSize: 24, totalPages: Math.max(1, Math.ceil(total / 24)) }
}

// League.country is required in Prisma, but EA sync inserts this placeholder.
export function displayCountry(country: string): string | null {
  const value = country.trim()
  return !value || ["não informado", "unknown", "n/a"].includes(value.toLowerCase())
    ? null : value
}
