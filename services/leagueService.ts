import { projectPublicRead } from './publicReadProjection.server'
import { GLOBAL_SEARCH_VERSION,searchEntityMatches } from '../lib/globalSearch'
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
import { eligibleEaDirectoryLeagues, eligibleEaDirectoryClubGroups, eaDirectoryClubGroup, directoryClubGroupText, eaDirectoryLeagueIdentityWhere } from "../lib/eaLeagueDirectory"
import { selectedEaCatalog } from "../lib/selectedEaCatalog.server"
import type { Locale } from "../lib/i18n"

const leagueSelect = {
  id: true, name: true, slug: true, country: true,
  _count: { select: { clubs: { where: { eaImportVisibility: "PUBLIC" } } } },
} satisfies Prisma.LeagueSelect

const readConcurrentCareerLeagues = concurrentCatalogueReads<string, Awaited<ReturnType<typeof readLeagueDirectory>>>(32)

export function getGameCareerLeagueCatalog(input: DirectoryInput, locale: Locale) {
  return projectPublicRead('leagues:game', [GLOBAL_SEARCH_VERSION,parseDirectoryParams(input),locale], () => readConcurrentLeagueDirectory(input,locale,"GAME"))
}

function readConcurrentLeagueDirectory(input: DirectoryInput, locale: Locale, context: ClubCatalogueContext) {
  const params = parseDirectoryParams(input)
  return readConcurrentCareerLeagues(JSON.stringify([locale, context, params]),
    () => readLeagueDirectory(params, locale, context))
}

async function readLeagueDirectory(input: DirectoryInput, locale: Locale, context: ClubCatalogueContext) {
  const { search, page, pageSize } = parseDirectoryParams(input)
  const snapshot = selectedEaCatalog()
  const leagues = eligibleEaDirectoryLeagues(snapshot), groups = eligibleEaDirectoryClubGroups(snapshot)
  const members = context === "REAL" ? await getClubMembershipIndex(context) : null
  const [rows, groupClubs] = await Promise.all([
    leagues.length ? readCatalogueQuery(() => prisma.league.findMany({
    where: eaDirectoryLeagueIdentityWhere(snapshot),
    select: { ...leagueSelect, _count: { select: { clubs: { where: { id: { in: [...(members?.keys() ?? [])] } } } } } },
    })) : [],
    groups.length ? readCatalogueQuery(() => prisma.club.findMany({
      where: { eaImportVisibility: "PUBLIC", externalId: { in: [...new Set(groups.flatMap(group => [...group.clubEaIds]))] } },
      select: { id: true, externalId: true },
    })) : [],
  ])
  const identities = new Map(rows.map(row => [row.id, row]))
  const entries = leagues.filter(group => identities.get(group.id)?.slug === group.slug).map(({ id, name, slug, clubEaIds }) => ({
    id, name: context === "REAL" ? identities.get(id)!.name : name, slug,
    country: identities.get(id)?.country ?? "", _count: { clubs: context === "REAL" ? identities.get(id)!._count.clubs : clubEaIds.length },
    catalogGroup: undefined as string | undefined, categoryLabel: undefined as string | undefined, assetEntityId: id,
  }))
  for (const group of groups) {
    const present = groupClubs.filter(club => club.externalId && group.clubEaIds.includes(club.externalId))
    if (!present.length) continue
    const text = directoryClubGroupText(group, locale)
    entries.push({ id: group.id, name: text.name, slug: group.slug, country: "", _count: { clubs: present.length },
      catalogGroup: group.slug, categoryLabel: text.label, assetEntityId: group.assetEntityId })
  }
  const matched = (search ? searchEntityMatches(entries.map(entry=>({...entry,aliases:[identities.get(entry.id)?.name??'',leagues.find(l=>l.id===entry.id)?.name??'']})),search) : entries)
    .sort((a, b) => a.name.localeCompare(b.name, locale) || a.id.localeCompare(b.id))
  const start = (page - 1) * pageSize
  const visible = matched.slice(start, start + pageSize)
  const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({
    context, leagueIds: visible.map(entry => entry.assetEntityId),
  }))
  return {
    leagues: visible.map(({ assetEntityId, catalogGroup, categoryLabel, ...league }) => ({ ...league,
      ...(catalogGroup ? { catalogGroup, categoryLabel } : {}), asset: assets.leagues.get(assetEntityId) ?? null })),
    ...directoryPagination(matched.length, page),
  }
}

export async function getLeagueCatalog(input: DirectoryInput = {}, locale: Locale = "pt") {
  const params = parseDirectoryParams(input)
  return projectPublicRead('leagues:list', [GLOBAL_SEARCH_VERSION,params,locale], () => readConcurrentLeagueDirectory(input,locale,params.membershipContext ?? "GAME"))
}

export const getCatalogueClubGroup = cache((slug: string, context: ClubCatalogueContext, locale: Locale) =>
  projectPublicRead('clubs:catalog-group', [slug,context,locale], async () => {
    const group = eaDirectoryClubGroup(selectedEaCatalog(), slug)
    if (!group) return null
    const assets = await readCatalogueQuery(() => getBrandAssetsForEntities({ context, leagueIds: [group.assetEntityId] }))
    return { ...group, ...directoryClubGroupText(group, locale), asset: assets.leagues.get(group.assetEntityId) ?? null }
  }))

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
