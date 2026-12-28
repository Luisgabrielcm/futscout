import { projectPublicRead } from './publicReadProjection.server'
import "server-only"
import { cache } from "react"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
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
import { gameLeagueGroup } from "../lib/gameCareerClubDirectory"
import { eligibleEaDirectoryLeagues, eaDirectoryLeagueIdentityWhere } from "../lib/eaLeagueDirectory"
import { selectedEaCatalog } from "../lib/selectedEaCatalog.server"
import type { Locale } from "../lib/i18n"

const leagueSelect = {
  id: true, name: true, slug: true, country: true,
  _count: { select: { clubs: { where: { eaImportVisibility: "PUBLIC" } } } },
} satisfies Prisma.LeagueSelect

const readConcurrentCareerLeagues = concurrentCatalogueReads<string, Awaited<ReturnType<typeof readGameCareerLeagues>>>(32)

export function getGameCareerLeagueCatalog(input: DirectoryInput, locale: Locale) {
  return projectPublicRead('leagues:game', [parseDirectoryParams(input),locale], () => uncachedGetGameCareerLeagueCatalog(input,locale))
}

function uncachedGetGameCareerLeagueCatalog(input: DirectoryInput, locale: Locale) {
  const { search, page, pageSize } = parseDirectoryParams(input)
  return readConcurrentCareerLeagues(JSON.stringify([locale, search, page, pageSize]),
    () => readGameCareerLeagues(locale, search, page, pageSize))
}

async function readGameCareerLeagues(locale: Locale, search: string | undefined, page: number, pageSize: number) {
  const snapshot = selectedEaCatalog()
  const groups = eligibleEaDirectoryLeagues(snapshot)
  const rows = groups.length ? await readCatalogueQuery(() => prisma.league.findMany({
    where: eaDirectoryLeagueIdentityWhere(snapshot),
    select: { id: true, slug: true, country: true },
  })) : []
  const identities = new Map(rows.map(row => [row.id, row]))
  const entries = groups.filter(group => identities.get(group.id)?.slug === group.slug).map(({ id, name, slug, clubEaIds }) => ({
    id, name, slug, country: identities.get(id)?.country ?? "", _count: { clubs: clubEaIds.length },
  }))
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale)
  const query = fold(search ?? "")
  const matched = entries.filter(entry => fold(entry.name).includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
  const start = (page - 1) * pageSize
  const visible = matched.slice(start, start + pageSize)
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({
    context: "GAME", leagueIds: visible.map(entry => entry.id),
  }))
  return {
    leagues: visible.map(league => ({ ...league, asset: assets.leagues.get(league.id) ?? null })),
    ...directoryPagination(matched.length, page),
  }
}

export async function getLeagueCatalog(input: DirectoryInput = {}) {
  return projectPublicRead('leagues:list', [parseDirectoryParams(input)], () => uncachedGetLeagueCatalog(input))
}

async function uncachedGetLeagueCatalog(input: DirectoryInput = {}) {
  const { search, page, pageSize, membershipContext = "GAME" } = parseDirectoryParams(input)
  const membership = await getClubMembershipIndex(membershipContext)
  const eligible = { id: { in: [...membership.keys()] } }
  const where: Prisma.LeagueWhereInput = {
    ...eaDirectoryLeagueIdentityWhere(selectedEaCatalog()),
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
  return {
    leagues: leagues.map(league => ({ ...league, asset: assets.leagues.get(league.id) ?? null })),
    ...directoryPagination(total, page),
  }
}

const uncachedgetLeagueBySlug = cache(async (slug: string, context: ClubCatalogueContext = "GAME") => {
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
  return getClubs({ ...input, league: slug }, { gameLeaguePage: membershipContext !== "REAL", publicDirectory:true })
}

export async function getLeaguePlayers(slug: string, input: Pick<DirectoryInput, "page" | "membershipContext"> = {}, locale: "pt" | "en" = "pt") {
  const { page, pageSize, membershipContext = "GAME" } = parseDirectoryParams(input)
  if (membershipContext === "GAME" && isNativeGameTournament(slug)) {
    return { players: [], ...directoryPagination(0, page) }
  }
  const membership = await getClubMembershipIndex(membershipContext)
  const nativeGroup = membershipContext === "GAME" ? gameLeagueGroup(selectedEaCatalog(), slug) : null
  const clubs = await readCatalogueQuery(() => prisma.club.findMany({
    where: {
      ...(nativeGroup ? { externalId: { in: nativeGroup.clubEaIds }, eaImportVisibility: "PUBLIC" } : { league: { slug } }),
      id: { in: [...membership.keys()] },
    },
    select: { id: true },
  }))
  const playerIds = clubs.flatMap(club => membership.get(club.id)?.playerIds ?? [])
  return getPlayers({ page, pageSize, sort: "overall-desc", membershipContext, economicContext: membershipContext },
    { locale, playerIds, verifiedClubRoster: true })
}

export const getLeagueBySlug = cache((slug: string, context: ClubCatalogueContext = "GAME") => projectPublicRead('leagues:profile', [slug,context], () => uncachedgetLeagueBySlug(slug,context)))
