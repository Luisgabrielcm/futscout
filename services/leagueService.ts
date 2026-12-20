import "server-only"
import { cache } from "react"
import { prisma } from "../lib/prisma"
import type { Prisma } from "../app/generated/prisma/client"
import { directoryPagination, parseDirectoryParams, type DirectoryInput } from "../lib/directoryCatalogParams"
import { getClubs } from "./clubService"
import { getPlayers } from "./playerService"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { readCatalogueQuery } from "../lib/futscoutPotential/catalog"

const leagueSelect = {
  id: true, name: true, slug: true, country: true,
  _count: { select: { clubs: { where: { eaImportVisibility: "PUBLIC" } } } },
} satisfies Prisma.LeagueSelect

export async function getLeagueCatalog(input: DirectoryInput = {}) {
  const { search, page, pageSize } = parseDirectoryParams(input)
  const where: Prisma.LeagueWhereInput = {
    clubs: { some: { eaImportVisibility: "PUBLIC" } },
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
  }
  const [total, leagues] = await Promise.all([
    readCatalogueQuery(() => prisma.league.count({ where })),
    readCatalogueQuery(() => prisma.league.findMany({
      where, select: leagueSelect, orderBy: [{ name: "asc" }, { id: "asc" }],
      take: pageSize, skip: (page - 1) * pageSize,
    })),
  ])
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({ context: "GAME", leagueIds: leagues.map(league => league.id) }))
  return { leagues: leagues.map(league => ({ ...league, asset: assets.leagues.get(league.id) ?? null })), ...directoryPagination(total, page) }
}

export const getLeagueBySlug = cache(async (slug: string) => {
  const league = await readCatalogueQuery(() => prisma.league.findUnique({ where: { slug }, select: leagueSelect }))
  if (!league || league._count.clubs === 0) return null
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({ context: "GAME", leagueIds: [league.id] }))
  return { ...league, asset: assets.leagues.get(league.id) ?? null }
})

export function getLeagueClubs(slug: string, input: Pick<DirectoryInput, "page" | "sort"> = {}) {
  return readCatalogueQuery(() => getClubs({ page: input.page, sort: input.sort, league: slug }))
}

export function getLeaguePlayers(slug: string, input: Pick<DirectoryInput, "page"> = {}, locale: "pt" | "en" = "pt") {
  const { page, pageSize } = parseDirectoryParams(input)
  return getPlayers({ league: slug, page, pageSize, sort: "overall-desc" }, { locale })
}
