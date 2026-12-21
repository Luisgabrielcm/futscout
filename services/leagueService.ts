import "server-only"
import { cache } from "react"
import { prisma } from "../lib/prisma"
import type { Prisma } from "../app/generated/prisma/client"
import { directoryPagination, parseDirectoryParams, type DirectoryInput } from "../lib/directoryCatalogParams"
import { getClubs } from "./clubService"
import { getClubMembershipIndex, type ClubCatalogueContext } from "./clubMembershipCatalog.server"
import { getPlayers } from "./playerService"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { readCatalogueQuery } from "../lib/futscoutPotential/catalog"
import { nativeGameTournaments } from "../lib/sharedCatalogueVisuals"
import { isNativeGameTournament } from "../lib/nativeGameTournamentSlug"

const leagueSelect = {
  id: true, name: true, slug: true, country: true,
  _count: { select: { clubs: { where: { eaImportVisibility: "PUBLIC" } } } },
} satisfies Prisma.LeagueSelect

export async function getLeagueCatalog(input: DirectoryInput = {}) {
  const { search, page, pageSize, membershipContext = "GAME" } = parseDirectoryParams(input)
  const membership = await getClubMembershipIndex(membershipContext)
  const eligible = { id: { in: [...membership.keys()] } }
  const where: Prisma.LeagueWhereInput = {
    clubs: { some: eligible },
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
  }
  const [total, leagues] = await Promise.all([
    readCatalogueQuery(() => prisma.league.count({ where })),
    readCatalogueQuery(() => prisma.league.findMany({
      where, select: { ...leagueSelect, _count: { select: { clubs: { where: eligible } } } }, orderBy: [{ name: "asc" }, { id: "asc" }],
      take: pageSize, skip: (page - 1) * pageSize,
    })),
  ])
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({ context: membershipContext, leagueIds: leagues.map(league => league.id) }))
  const tournaments = membershipContext === "GAME" ? nativeGameTournaments(search) : []
  const firstTournament = Math.max(0, (page - 1) * pageSize - total)
  return {
    leagues: [
      ...leagues.map(league => ({ ...league, asset: assets.leagues.get(league.id) ?? null })),
      ...tournaments.slice(firstTournament, firstTournament + pageSize - leagues.length),
    ],
    ...directoryPagination(total + tournaments.length, page),
  }
}

export const getLeagueBySlug = cache(async (slug: string, context: ClubCatalogueContext = "GAME") => {
  if (context === "GAME" && isNativeGameTournament(slug)) {
    return nativeGameTournaments().find(row => row.slug === slug) ?? null
  }
  const league = await readCatalogueQuery(() => prisma.league.findUnique({ where: { slug }, select: leagueSelect }))
  if (!league) return null
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({ context, leagueIds: [league.id] }))
  return { ...league, asset: assets.leagues.get(league.id) ?? null }
})

export function getLeagueClubs(slug: string, input: Pick<DirectoryInput, "page" | "sort" | "membershipContext"> = {}) {
  const { page, membershipContext } = parseDirectoryParams(input)
  if (membershipContext !== "REAL" && isNativeGameTournament(slug)) {
    return Promise.resolve({ clubs: [], ...directoryPagination(0, page) })
  }
  return getClubs({ ...input, league: slug })
}

export async function getLeaguePlayers(slug: string, input: Pick<DirectoryInput, "page" | "membershipContext"> = {}, locale: "pt" | "en" = "pt") {
  const { page, pageSize, membershipContext = "GAME" } = parseDirectoryParams(input)
  if (membershipContext === "GAME" && isNativeGameTournament(slug)) {
    return { players: [], ...directoryPagination(0, page) }
  }
  const membership = await getClubMembershipIndex(membershipContext)
  const clubs = await readCatalogueQuery(() => prisma.club.findMany({
    where: { league: { slug }, id: { in: [...membership.keys()] } }, select: { id: true },
  }))
  const playerIds = clubs.flatMap(club => membership.get(club.id)?.playerIds ?? [])
  return getPlayers({ page, pageSize, sort: "overall-desc", membershipContext, economicContext: membershipContext },
    { locale, playerIds, verifiedClubRoster: true })
}
