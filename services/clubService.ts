import { projectPublicRead } from './publicReadProjection.server'
import { displayCatalogueClubName } from "../lib/sharedCatalogueVisuals"
import { catalogueClubSearchAliases, normalizeClubSearch } from "../lib/catalogueClubSearch.server"
import { selectedClubShirt } from "../lib/nativeFc27Profile"
import { publishedGameMarketReference } from "../lib/realEconomicGameFallback"
import "server-only"
import { cache } from "react"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
import { prisma } from "../lib/prisma"
import { Prisma } from "../app/generated/prisma/client"
import { directoryPagination, parseDirectoryParams, type DirectoryInput } from "../lib/directoryCatalogParams"
import { getPlayers, getClubRosterCards } from "./playerService"
import { calculateClubRating, compareRatedClubs } from "../lib/clubRating"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { BAYER_LEVERKUSEN_LEGACY_ALIAS, isVerifiedLegacyClubAlias } from "./clubIdentityAliases"
import { futscoutPotentialReadSelect, readFutscoutPotential } from "../lib/futscoutPotential/read"
import { economicMarketValueReadSelect, readEconomicMarketValue } from "../lib/economicData/read"
import { selectedEaCatalog, selectedEaPlayer } from '../lib/selectedEaCatalog.server'
import { readCatalogueQuery } from "../lib/prismaReadOnly"
import { getClubMembership, getClubMembershipIndex, getVisibleGameClubMembership, type ClubCatalogueContext } from "./clubMembershipCatalog.server"
import { REST_OF_WORLD_SLUG, restOfWorldClubIds } from "../lib/restOfWorldGame"
import { gameCareerClubIds, gameCareerLeagues, gameLeagueGroup } from "../lib/gameCareerClubDirectory"
import { gamePublicClubGroups, publicClubsInLeague } from '../lib/gamePublicClubDirectory'
import { fc27ClubGameData } from '../lib/fc27ClubGameData'
import { getPublicClubCountries } from './clubCountryRead.server'
import { eaDirectoryClubGroup } from "../lib/eaLeagueDirectory"

const clubSelect = {
  id: true, name: true, slug: true, imageUrl: true,
  league: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ClubSelect

const pendingClubPages=concurrentCatalogueReads<string,Awaited<ReturnType<typeof readClubs>>>(64)
export function getClubs(input: DirectoryInput = {}, { careerDirectory = false, gameLeaguePage = false, publicDirectory = false, catalogGroup }: {careerDirectory?: boolean; gameLeaguePage?: boolean; publicDirectory?: boolean; catalogGroup?: string} = {}) {
  return projectPublicRead('clubs:list', [parseDirectoryParams(input),{careerDirectory,gameLeaguePage,publicDirectory,...(catalogGroup ? {catalogGroup} : {})}], () => uncachedGetClubs(input,{careerDirectory,gameLeaguePage,publicDirectory,...(catalogGroup ? {catalogGroup} : {})}))
}

function uncachedGetClubs(input: DirectoryInput = {}, { careerDirectory = false, gameLeaguePage = false, publicDirectory = false, catalogGroup }: {careerDirectory?: boolean; gameLeaguePage?: boolean; publicDirectory?: boolean; catalogGroup?: string} = {}) {
  const params=parseDirectoryParams(input)
  return pendingClubPages(JSON.stringify([params,careerDirectory,gameLeaguePage,publicDirectory,catalogGroup]),()=>readCatalogueQuery(() => readClubs(params, careerDirectory, gameLeaguePage, publicDirectory, catalogGroup)))
}

async function readClubs(input: DirectoryInput, careerDirectory: boolean, gameLeaguePage: boolean, publicDirectory: boolean, catalogGroup?: string) {
  const { search, league, country, page, pageSize, sort, membershipContext = "GAME" } = parseDirectoryParams(input)
  const restOfWorld = league === REST_OF_WORLD_SLUG
  const nativeDirectory = !catalogGroup && careerDirectory && membershipContext === "GAME"
  // Public discovery in both contexts uses proven club presence, independently
  // of licensed players. Career import deliberately retains its narrower scope.
  const snapshot = selectedEaCatalog()
  const navigationGroup = catalogGroup ? eaDirectoryClubGroup(snapshot, catalogGroup) : null
  if (catalogGroup && !navigationGroup) return { clubs: [], ...directoryPagination(0, page) }
  const leagueGroup = !catalogGroup && gameLeaguePage && league ? gameLeagueGroup(snapshot, league) : null
  const group = navigationGroup?.clubEaIds ?? (publicDirectory ? publicClubsInLeague(snapshot,membershipContext === 'GAME' ? league : undefined) : leagueGroup?.clubEaIds ?? (nativeDirectory ? gameCareerClubIds(snapshot, league) : restOfWorld ? restOfWorldClubIds(membershipContext === 'GAME' ? snapshot : null) : null))
  if ((catalogGroup || publicDirectory || nativeDirectory || restOfWorld) && !group?.length) return { clubs: [], ...directoryPagination(0, page) }
  const nativeLeaguesByClub = new Map((publicDirectory ? gamePublicClubGroups(snapshot) : gameCareerLeagues(snapshot)).flatMap(({ clubEaIds, id, name, slug }) =>
    clubEaIds.map(clubEaId => [clubEaId, { id, name, slug }] as const)))
  const restOfWorldIds = new Set(restOfWorldClubIds(snapshot))
  const directoryMembers = membershipContext === 'REAL' || !group ? await getClubMembershipIndex(membershipContext) : null
  const countryIds = country ? (await getPublicClubCountries()).filter(row=>row.country===country).map(row=>row.id) : null
  const identitySelect = { id: true, name: true, externalId: true, apiFootballId: true, leagueId: true } satisfies Prisma.ClubSelect
  const [placeholder, target] = group ? [null, null] : await Promise.all([
    prisma.club.findUnique({ where: { slug: BAYER_LEVERKUSEN_LEGACY_ALIAS.slug }, select: identitySelect }),
    prisma.club.findUnique({ where: { apiFootballId: BAYER_LEVERKUSEN_LEGACY_ALIAS.targetApiFootballId }, select: identitySelect }),
  ])
  const alias = placeholder && target && directoryMembers && !directoryMembers.has(placeholder.id) &&
    isVerifiedLegacyClubAlias({ requestedSlug: BAYER_LEVERKUSEN_LEGACY_ALIAS.slug, placeholder, target })
    ? { placeholder, target } : null
  const searchAliases = search ? catalogueClubSearchAliases(search) : []
  if (search && alias && alias.placeholder.name.toLowerCase().includes(search.toLowerCase())) {
    searchAliases.push(alias.target.id)
  }
  // Apply the same eligible roster before count, ordering and pagination.
  const where: Prisma.ClubWhereInput = {
    eaImportVisibility: "PUBLIC",
    ...(search ? { OR: [
      { name: { contains: search.trim().replace(/\s+/g, " "), mode: "insensitive" } },
      ...(normalizeClubSearch(search) !== search.trim().replace(/\s+/g, " ").toLowerCase()
        ? [{ name: { contains: normalizeClubSearch(search), mode: "insensitive" as const } }] : []),
      ...(searchAliases.length ? [{ id: { in: searchAliases } }] : []),
      ...(group && search.toLowerCase() === "aek atenas" ? [{ externalId: "278" }] : []),
    ] } : {}),
    ...(group ? { externalId: { in: [...group] } } : {
      ...(league ? { league: { is: { slug: league } } } : {}),
      id: { in: [...(directoryMembers?.keys() ?? [])].filter(id => id !== alias?.placeholder.id) },
    }),
    ...(countryIds ? { AND:[{id:{in:countryIds}}] } : {}),
    ...(publicDirectory && membershipContext === 'REAL' && league ? {league:{is:{slug:league}}} : {}),
  }
  const [total, clubs] = await Promise.all([
    prisma.club.count({ where }),
    prisma.club.findMany({
      where, select: { ...clubSelect, externalId: true }, orderBy: [{ name: sort === "name-desc" ? "desc" : "asc" }, { id: "asc" }],
      ...(sort === "best" ? {} : { take: pageSize, skip: (page - 1) * pageSize }),
    }),
  ])
  const members = directoryMembers ?? await getVisibleGameClubMembership(snapshot!, clubs)
  const rated = clubs.map(({ externalId, ...club }) => {
    const membership = members.get(club.id)
    const nativeLeague = (publicDirectory && membershipContext === 'GAME' || nativeDirectory) && externalId ? nativeLeaguesByClub.get(externalId) : undefined
    return { ...club, externalId, game:fc27ClubGameData(externalId), league: leagueGroup ? { id: leagueGroup.id, name: leagueGroup.name, slug: leagueGroup.slug } : nativeLeague ?? club.league, name: displayCatalogueClubName(club),
      isRestOfWorld: externalId !== null && restOfWorldIds.has(externalId), _count: { players: membership?.playerIds.length ?? 0 },
      rating: membership?.rating ?? calculateClubRating([], 0) }
  })
  const ranked = sort === "best"
    ? rated.sort(publicDirectory || catalogGroup ? (a,b)=>(b.game.stars??-1)-(a.game.stars??-1)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id) : compareRatedClubs)
      .slice((page - 1) * pageSize, page * pageSize)
    : rated
  const assets = await getBrandAssetsForEntities({ context: membershipContext, clubIds: ranked.map(club => club.id), leagueIds: ranked.map(club => club.league.id) })
  const result = ranked.map(club => ({ ...club,
    slug: alias && club.id === alias.target.id ? BAYER_LEVERKUSEN_LEGACY_ALIAS.slug : club.slug,
    asset: assets.clubs.get(club.id) ?? null,
    league: { ...club.league, asset: assets.leagues.get(club.league.id) ?? null } }))
  return { clubs: result, ...directoryPagination(total, page) }
}

export async function getClubRatings(clubs: { id: string; total: number }[], context: ClubCatalogueContext = "GAME") {
  return projectPublicRead('clubs:ratings', [clubs,context], () => uncachedGetClubRatings(clubs,context))
}

async function uncachedGetClubRatings(clubs: { id: string; total: number }[], context: ClubCatalogueContext = "GAME") {
  if (clubs.length === 1) {
    const { id } = clubs[0]
    const membership = await getClubMembership(context, id)
    return new Map([[id, membership?.rating ?? calculateClubRating([], 0)]])
  }
  const members = await getClubMembershipIndex(context)
  return new Map(clubs.map(club => [club.id, members.get(club.id)?.rating ?? calculateClubRating([], 0)]))
}

// Overview loads only one club's compact roster. No stats/PlayStyle/attribute joins.
export async function getClubRoster(clubId: string, locale: "pt" | "en" = "pt", context: ClubCatalogueContext = "GAME") {
  return projectPublicRead('clubs:roster', [clubId,locale,context], () => uncachedGetClubRoster(clubId,locale,context))
}

async function uncachedGetClubRoster(clubId: string, locale: "pt" | "en" = "pt", context: ClubCatalogueContext = "GAME") {
  const membership = await getClubMembership(context, clubId)
  if (!membership) return []
  const selection = context === "GAME" ? selectedEaCatalog() : null
  const club = selection ? await prisma.club.findUnique({ where: { id: clubId }, select: { externalId: true } }) : null
  const rows = await prisma.player.findMany({ where: { eaImportVisibility: "PUBLIC", id: { in: membership.playerIds } }, select: {
    id: true, externalId: true, slug: true, name: true, imageUrl: true, position: true, officialOverall: true,
    ...(selection ? { dateOfBirth: true, clubId: true } as const : {}),
    secondaryPosition: true, secondaryPositions: true, potential: true,
    economicCurrents: economicMarketValueReadSelect,
    currentFutscoutPotential: futscoutPotentialReadSelect,
  }, orderBy: [{ officialOverall: "desc" }, { name: "asc" }, { id: "asc" }] })
  const roster = rows.flatMap(row => {
    const selected = selection ? selectedEaPlayer(row) : null
    const { currentFutscoutPotential: _current, economicCurrents: _economic, dateOfBirth: _birth, clubId: _club, ...fields } = row
    void _current
    void _economic
    void _birth
    void _club
    const market = readEconomicMarketValue(row)
    return [{ ...fields, ...readFutscoutPotential(row), ...market, ...(selection ? { nativeIdentityVerified: !!selected } : {}), ...(selected ? {
      clubShirtNumber: selectedClubShirt(selected.club, club?.externalId),
      gameMarketReference: publishedGameMarketReference(selected, market.marketValueReadState, locale),
      officialOverall: selected.overall ?? row.officialOverall, position: selected.position ?? row.position,
      secondaryPosition: selected.position ? selected.positions[0] ?? null : row.secondaryPosition,
      secondaryPositions: selected.position ? selected.positions : row.secondaryPositions
    } : {}) }]
  })
  return selection ? roster.sort((a, b) => b.officialOverall - a.officialOverall || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) : roster
}

// Request-local memoization shares the detail lookup with generateMetadata.
const uncachedgetClubBySlug = cache(async (slug: string, context: ClubCatalogueContext = "GAME") => {
  const identitySelect = { ...clubSelect, externalId: true, apiFootballId: true, leagueId: true } satisfies Prisma.ClubSelect
  const requested = await prisma.club.findUnique({ where: { slug, eaImportVisibility: "PUBLIC" }, select: identitySelect })
  if (!requested) return null

  let club = requested
  let membership: Awaited<ReturnType<typeof getClubMembership>>
  if (slug === BAYER_LEVERKUSEN_LEGACY_ALIAS.slug &&
      requested.externalId === BAYER_LEVERKUSEN_LEGACY_ALIAS.placeholderEaExternalId) {
    const [target, requestedMembership] = await Promise.all([
      prisma.club.findUnique({
        where: { apiFootballId: BAYER_LEVERKUSEN_LEGACY_ALIAS.targetApiFootballId, eaImportVisibility: "PUBLIC" },
        select: identitySelect,
      }),
      getClubMembership(context, requested.id),
    ])
    membership = requestedMembership
    if (!requestedMembership && target && isVerifiedLegacyClubAlias({ requestedSlug: slug, placeholder: requested, target })) {
      club = {
        ...target,
        // Keep the already published legacy path resolving; links inside the detail stay on it.
        slug,
      }
    }
  }

  const [assets, members] = await Promise.all([
    getBrandAssetsForEntities({ context, clubIds: [club.id], leagueIds: [club.league.id] }),
    membership ?? getClubMembership(context, club.id),
  ])
  return { id: club.id, name: displayCatalogueClubName(club), slug: club.slug, externalId: club.externalId, imageUrl: club.imageUrl, apiFootballId: club.apiFootballId,
    _count: { players: members?.playerIds.length ?? 0 }, asset: assets.clubs.get(club.id) ?? null,
    league: { ...club.league, asset: assets.leagues.get(club.league.id) ?? null } }
})

export async function getClubPlayers(clubId: string, input: import("../lib/playerCatalogParams").GetPlayersParams = {},
  locale: "pt" | "en" = "pt") {
  const context = input.membershipContext ?? "GAME"
  const playerIds = (await getClubMembership(context, clubId))?.playerIds ?? []
  return getPlayers({ ...input, membershipContext: context, economicContext: context },
    { playerIds, verifiedClubRoster: true, locale })
}

export const getClubBySlug = cache((slug: string, context: ClubCatalogueContext = "GAME") => projectPublicRead('clubs:profile', [slug,context], () => uncachedgetClubBySlug(slug,context)))
/** Same membership as the club count and squad tab; no pagination or alternate eligibility rule. */
export async function getClubOverviewRoster(clubId: string, locale: "pt" | "en" = "pt", context: ClubCatalogueContext = "GAME") {
  const membership = await getClubMembership(context, clubId)
  const players = await getClubRosterCards(membership?.playerIds ?? [], context, locale)
  return players.map(player => ({ ...player, card: player, secondaryPosition: player.secondaryPosition ?? null, imageUrl: player.image ?? null, officialOverall: player.baseOverall }))
}
