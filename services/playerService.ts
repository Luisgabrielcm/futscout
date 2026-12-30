import { projectPublicRead,publicRootProofScope } from './publicReadProjection.server'
import { realPublicEconomics } from '../lib/realPublicEconomics'
import type {DirectoryJointSelection} from '../lib/publicMembershipProjection'
import { selectedClubShirt } from "../lib/nativeFc27Profile"
import { publishedGameMarketReference, realGameEconomicFallback } from "../lib/realEconomicGameFallback"
import { readPublicPlayerBySlug } from './publicPlayerRead'
import { applyOfficialGameVisuals } from '../lib/officialGameVisuals'
import { gameComparisonPositions, selectSimilarGamePlayers } from "../lib/similarGamePlayers"
import { projectFC27PublicEconomics } from "../lib/fc27PublicProjection"
import { readFcIq, fcIqFilterIds } from './fcIqRead.server'
import { fcIqMatchingCodes } from '../lib/fcIq'
import { readPlayStyleAvailability } from './playStyleAvailabilityRead.server'
import "server-only"
import { cache } from "react"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
import { FC27_POLICY, fc27PublicationReady, type CareerEconomicView } from "../lib/fc27Economics"
import { effectiveEconomicParams, hasEconomicFilters, economicSort, matchesCatalogEconomics, compareCatalogEconomics } from "../lib/fc27CatalogEconomics"
import { canReadClubContexts } from "../lib/clubContextReadGate"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { displayedGameMembership } from "../lib/realGameProjection"
import type { JointSelection } from "./jointTransferRead.server"

import { prisma } from "../lib/prisma"
import { parsePlayerCatalogParams } from "../lib/playerCatalogParams"
import { getPlayerOrderBy } from "../lib/playerCatalogOrder"
import { nationalityFilterAliases } from "../lib/nationalitySearch"
import { gameNationalityLabel } from '../lib/nationalityMembership'
import {GLOBAL_SEARCH_VERSION,planGlobalSearch,resolvePlayerSearch,resolveEntityMatches} from '../lib/globalSearch'
import {catalogueClubSearchAliases} from '../lib/catalogueClubSearch.server'
import {getSearchEntities} from './searchEntities.server'
import type { GetPlayersParams } from "../lib/playerCatalogParams"
export type { GetPlayersParams, PlayerSort } from "../lib/playerCatalogParams"

import {
  calculateAge,
  mapDatabasePlayer,
  mapDatabasePlayerProfile,
  type PlayerProfile,
} from "../mappers/mapDatabasePlayer"

import type {
  Player,
} from "../types/player"

import type {
  Prisma,
} from "../app/generated/prisma/client"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { futscoutPotentialReadSelect, readFutscoutPotential } from "../lib/futscoutPotential/read"
import { featuredPlayerIdsSql, potentialWhere, potentialPageSql, readCatalogueQuery } from "../lib/futscoutPotential/catalog"
import { economicMarketValueReadSelect, readEconomicMarketValue } from "../lib/economicData/read"
import { applyMarketValueWhere, currentEstimateHashesSql } from "../lib/economicData/catalog"
import { manualWage, readManualEconomics } from "./adminEconomic.server"
import { readResearchEconomics } from "./researchEconomicRead.server"
import { researchWage } from "../lib/researchEconomic"
import { readGenericGameWage } from "../lib/genericGameWage.server"
import { confirmedEconomicFreeAgent, zeroGameSalary, zeroGameFreeAgentEconomics } from "../lib/publicEconomicOverlay"
import { selectedEaCatalog, selectedEaPlayer, selectedRosterMembership } from '../lib/selectedEaCatalog.server'
import { selectedAvailability, selectedClubBindings, selectedDatabasePlayer } from './selectedEaPlayerRead'
import { selectedGameStyles } from './selectedGameStyles'
import { readRealEconomicGapReference, readReviewedRealClub } from './realEconomicGapReferences.server'
import { reviewedRealMarketCell } from '../lib/realEconomicGaps'
import { getClubMembershipIndex, readDirectoryJointSelections, type ClubCatalogueContext } from "./clubMembershipCatalog.server"

type DirectoryPlayer = Parameters<typeof mapDatabasePlayer>[0] & {
  approvedCurrentClub?: Prisma.PlayerGetPayload<{ include: Pick<typeof playerInclude, "approvedCurrentClub"> }>["approvedCurrentClub"]
}

async function mapPlayersWithBrandAssets(databasePlayers: DirectoryPlayer[], withWage = true,
  context: "GAME" | "REAL" = "GAME", existingSelections?: Map<string, JointSelection>, locale: "pt" | "en" = "pt",
  existingClubs?: Awaited<ReturnType<typeof selectedClubBindings>>): Promise<Player[]> {
  if (!databasePlayers.length) return []
  const baseById = new Map(databasePlayers.map(player => [player.id, player]))
  if (context === 'GAME' && selectedEaCatalog()) {
    const clubs = existingClubs ?? await selectedClubBindings(databasePlayers)
    databasePlayers = databasePlayers.map(player => selectedDatabasePlayer(player, clubs))
  }
  const joint = existingSelections ?? (jointReadConfiguration(globalThis.process?.env) ?
    await (await import("./jointTransferRead.server")).readJointTransferSelections(databasePlayers.map(p => p.externalId ?? null)) : new Map<string, JointSelection>())
  const approvedClubs = context === "REAL" ? databasePlayers.flatMap(player => {
    const club = player.approvedCurrentClub?.approvedClub
    return club?.eaImportVisibility === "PUBLIC" ? [[player.id, club] as const] : []
  }) : []
  const approvedByPlayer = new Map(approvedClubs)
  const nativeIds = databasePlayers.map(p => p.externalId).filter(id => canReadClubContexts(id, globalThis.process?.env))
  const jointClubs = databasePlayers.flatMap(player => {
    const selection = joint.get(player.externalId ?? "")
    if (!selection) return []
    const membership = context === "GAME" ? displayedGameMembership(selection.payload, selection.views.game) : selection.payload.jointTransfer.real
    return membership?.club ? [membership.club] : []
  })
  const [assets, manual, research, native, fc27] = await Promise.all([getBrandAssetsForEntities({
    context,
    clubIds: [...approvedClubs.map(([, club]) => club.id), ...databasePlayers.flatMap(player => player.club?.id ? [player.club.id] : []), ...jointClubs.map(club => club.id)],
    leagueIds: [...approvedClubs.map(([, club]) => club.league.id), ...databasePlayers.flatMap(player => player.club?.league.id ? [player.club.league.id] : []),
      ...jointClubs.flatMap(club => club.league ? [club.league.id] : [])],
  }),
    withWage ? readManualEconomics(databasePlayers.map(player => player.id)) : Promise.resolve(new Map()),
    withWage ? readResearchEconomics(databasePlayers.map(player => player.id)) : Promise.resolve(new Map()),
    nativeIds.length ? (await import("./playerClubContexts")).readPlayerClubContextsBatch(nativeIds) : Promise.resolve(new Map()),
    withWage && fc27PublicationReady(FC27_POLICY)
      ? import("./fc27EconomicRead.server").then(({readPublishedFC27EconomicBatch}) =>
        readPublishedFC27EconomicBatch(prisma, databasePlayers.map(p => p.id), context))
      : Promise.resolve(new Map<string, CareerEconomicView>()),
  ])
  const apply = joint.size ? (await import("./jointTransferRead.server")).applyJointPlayerPresentation : null
  const realPending = new Map<string, Parameters<typeof realPublicEconomics>[0]>()
  const mapped = databasePlayers.map(databasePlayer => {
    const selected = context === 'GAME' ? selectedEaPlayer(databasePlayer) : null
    const player = { ...mapDatabasePlayer(databasePlayer, context), ...readFutscoutPotential(baseById.get(databasePlayer.id) ?? databasePlayer, context), ...readEconomicMarketValue(databasePlayer), transferContext:context,
      ...(selected?.careerManagerMarket ? { gameCareerManagerMarket: selected.careerManagerMarket } : {}),
      ...(selected?.openFootballMarket ? { gameOpenFootballMarket: selected.openFootballMarket } : {}),
      ...(selected?.preliminaryMarket ? { gamePreliminaryMarket: { amount: selected.preliminaryMarket.amount } } : {}),
      ...(context === 'GAME' ? { fcIq: readFcIq(databasePlayer, context), playStyleAvailability: readPlayStyleAvailability(databasePlayer, context), eaAvailability: selectedAvailability(selected) } : {}),
      ...(native.has(databasePlayer.externalId ?? "") ? { clubContexts: native.get(databasePlayer.externalId!), transferContext: context } : {}) }
    const membershipEvidence = selectedRosterMembership(selected)
    if (membershipEvidence) player.gameRosterMembership = membershipEvidence
    if (player.club && databasePlayer.club?.id) player.club.asset = assets.clubs.get(databasePlayer.club.id) ?? null
    if (databasePlayer.club?.league.id) player.leagueAsset = assets.leagues.get(databasePlayer.club.league.id) ?? null
    const wage = manualWage(player.id, manual.get(player.id)) ?? researchWage(player.id, research.get(player.id))
      ?? (withWage ? readGenericGameWage(baseById.get(databasePlayer.id)!, context) : undefined)
    if (wage) player.wage = wage
    const selection = joint.get(databasePlayer.externalId ?? "")
    if (zeroGameSalary({ transferContexts: selection?.views, clubContexts: player.clubContexts, gameRosterMembership: player.gameRosterMembership }, context)) player.gameSalaryZero = true
    const decorate = (shown: Player) => {
      if (context === "REAL") {
        const real = shown.transferContexts?.real
        const legacy = shown.clubContexts?.real
        const approved = approvedByPlayer.get(shown.id)
        const state = real?.clubState ?? legacy?.status ?? (approved ? "CLUB" : "UNKNOWN")
        const verified = state === "CLUB" ? real?.playingClub ?? legacy?.club ?? (approved && { ...approved, eaId: approved.externalId }) : null
        const documentary = state === "CLUB" || state === "UNKNOWN"
          ? readReviewedRealClub({ id: shown.id, eaId: databasePlayer.externalId, dateOfBirth: shown.dateOfBirth }) : null
        const eaClubId = verified && "eaId" in verified && typeof verified.eaId === "string" ? verified.eaId : undefined
        if (!real && !legacy && approved) {
          shown.club = { id: approved.id, eaId: approved.externalId, name: approved.name, slug: approved.slug,
            imageUrl: approved.imageUrl, asset: assets.clubs.get(approved.id) ?? null }
          shown.league = approved.league.name
          shown.leagueId = approved.league.id
          shown.leagueSlug = approved.league.slug
          shown.leagueAsset = assets.leagues.get(approved.league.id) ?? null
        }
        const realClubMatches = verified != null && shown.club != null &&
          (("id" in verified && verified.id != null && verified.id === shown.club.id) || (eaClubId != null && eaClubId === shown.club.eaId))
        if (!realClubMatches) {
          shown.club = verified ? { name: verified.name, imageUrl: null } : state === "UNKNOWN" && documentary
            ? { name: documentary.club, imageUrl: null } : null
          shown.league = null
          shown.leagueId = undefined
          shown.leagueSlug = undefined
          shown.leagueAsset = null
          shown.leagueLogoUrl = null
        }
        const official = selectedEaPlayer(databasePlayer)
        const number = official?.available ? selectedClubShirt(official.club, eaClubId) : undefined
        if (number !== undefined) {
          shown.clubShirtNumber = number
          shown.clubShirtRosterVersion = official?.lastVersion
        }
        if (shown.marketValueReadState === "MISSING_CURRENT" && !confirmedEconomicFreeAgent(shown, context) && (state === "CLUB" || state === "UNKNOWN")) {
          const market = reviewedRealMarketCell(documentary, verified?.name, locale)
          const gameReference = realGameEconomicFallback(official, undefined, locale).market
          if (market || gameReference) shown.reviewedRealMarket = market ?? gameReference ?? undefined
        }
      }
      if (withWage && fc27PublicationReady(FC27_POLICY)) shown.careerEconomicCells = projectFC27PublicEconomics(context, fc27.get(player.id), manual.get(player.id), research.get(player.id), wage, player.id, locale,
        shown.transferContexts?.real?.clubState === "RETIRED" || shown.clubContexts?.real?.status === "RETIRED",
        zeroGameFreeAgentEconomics({ transferContexts: selection?.views ?? shown.transferContexts, clubContexts: shown.clubContexts, gameRosterMembership: shown.gameRosterMembership }, "GAME"), confirmedEconomicFreeAgent(shown, context)).cells
      if (withWage && context === 'REAL') {
        const input = {
        id: player.id, locale, manual: manual.get(player.id), research: research.get(player.id), wage,
        game: fc27.get(player.id), selected: selectedEaPlayer(databasePlayer),
        references: readRealEconomicGapReference(player.id, databasePlayer.externalId, locale, shown.dateOfBirth),
        reviewed: readReviewedRealClub({ id: shown.id, eaId: databasePlayer.externalId, dateOfBirth: shown.dateOfBirth }),
        confirmedRealClub: shown.club?.name,
        retired: shown.transferContexts?.real?.clubState === 'RETIRED' || shown.clubContexts?.real?.status === 'RETIRED',
        freeAgent: confirmedEconomicFreeAgent(shown, 'REAL'),
        }
        const economic = realPublicEconomics(input)
        shown.careerEconomicCells = economic.cells
        if (economic.needsGameFallback) realPending.set(shown.id, input)
      }
      if (selected) {
        shown.clubShirtNumber = selectedClubShirt(selected.club, shown.club?.eaId)
        shown.gameMarketReference = publishedGameMarketReference(selected, shown.marketValueReadState ?? "", locale)
      }
      const knownStyles = selectedGameStyles(selected)
      const visual = applyOfficialGameVisuals(knownStyles === null ? shown : { ...shown, playStyles: knownStyles }, context)
      if (!selected || (!selected.gameName && !selected.gameBirthDate && !selected.gameNationality)) return visual
      return { ...visual, name: selected.gameName ?? visual.name,
        nationality: gameNationalityLabel(selected.gameNationality, selected.gameNationalityEaId, selectedEaCatalog()?.edition) ?? visual.nationality,
        ...(selected.gameBirthDate ? { dateOfBirth: selected.gameBirthDate,
          age: calculateAge(new Date(selected.gameBirthDate)) } : {}) }
    }
    if (!apply || !(context === "GAME" ? selection?.views.game : selection?.views.real)) return decorate(player)
    const shown = apply(player, joint.get(databasePlayer.externalId ?? ""), context) as Player
    if (shown.club?.id) shown.club.asset = assets.clubs.get(shown.club.id) ?? null
    const membership = context === "GAME" ? selection && displayedGameMembership(selection.payload, selection.views.game) : selection?.payload.jointTransfer.real
    if (membership?.club?.league) shown.leagueAsset = assets.leagues.get(membership.club.league.id) ?? null
    if (selected?.club || selected?.gameFreeAgent) {
      shown.club = player.club
      shown.league = player.league
      shown.leagueId = player.leagueId
      shown.leagueSlug = player.leagueSlug
      shown.leagueAsset = player.leagueAsset
      shown.leagueLogoUrl = player.leagueLogoUrl
    }
    return decorate(shown)
  })
  if (realPending.size) {
    const games = await (await import('./fc27EconomicRead.server')).readPublishedFC27EconomicBatch(prisma, [...realPending.keys()], 'GAME')
    for (const player of mapped) {
      const input = realPending.get(player.id)
      if (input) player.careerEconomicCells = realPublicEconomics({ ...input, gameFallback: games.get(player.id) }).cells
    }
  }
  return mapped
}


/** Full cards for an already authenticated club membership, in one batch.
 * Keeps the catalogue mapper's source attributes, including dedicated keeper data in Real. */
export async function getClubRosterCards(playerIds: readonly string[], context: "GAME" | "REAL", locale: "pt" | "en") {
  if (!playerIds.length) return []
  const rows = await readCatalogueQuery(() => prisma.player.findMany({
    where: { id: { in: [...new Set(playerIds)] }, eaImportVisibility: "PUBLIC" },
    include: playerInclude,
    orderBy: [{ officialOverall: "desc" }, { name: "asc" }, { id: "asc" }],
  }))
  return mapPlayersWithBrandAssets(rows, true, context, undefined, locale)
}

/* ========================================
   INCLUDE PADRÃO
======================================== */

const playerInclude = {
  economicCurrents: economicMarketValueReadSelect,
  approvedCurrentClub: { select: { approvedClub: { select: { id: true, externalId: true, slug: true, name: true, imageUrl: true,
    eaImportVisibility: true, league: { select: { id: true, name: true, slug: true } } } } } },
  currentFutscoutPotential: futscoutPotentialReadSelect,
  club: {
    include: {
      league: true,
    },
  },

  attributes: true,

  goalkeeperAttributes: true,

  playStyles: {
    include: {
      playStyle: true,
    },
  },
} satisfies Prisma.PlayerInclude

/* ========================================
   RESULTADO
======================================== */

export type PlayersPage = {
  players: Player[]

  total: number

  page: number

  pageSize: number

  totalPages: number
}

/* ========================================
   IDADE MÁXIMA
======================================== */

function getBirthDateForMaxAge(
  maxAge: number
) {
  const today =
    new Date()

  return new Date(
    Date.UTC(
      today.getUTCFullYear() -
        maxAge -
        1,

      today.getUTCMonth(),

      today.getUTCDate() + 1
    )
  )
}

/* ========================================
   BUSCAR JOGADORES
======================================== */

type PlayerReadScope = { clubId?: string; searchClubIds?:string[];searchLeagueSlugs?:string[]; nationalities?: string[]; playerIds?: string[]; verifiedClubRoster?: boolean; locale?: "pt" | "en"; publicSearch?: boolean; skipEconomics?: boolean }
const readConcurrentPlayerPages = concurrentCatalogueReads<string, PlayersPage>(128)

export async function resolvePlayerSearchParams(input:GetPlayersParams){
 const parsed=parsePlayerCatalogParams(input)
 if(!parsed.search||parsed.searchKind==='name')return parsed
 const plan=planGlobalSearch(parsed.search)
 const entities=plan.remainder&&!plan.literal?await getSearchEntities(parsed.membershipContext??parsed.economicContext??'GAME'):undefined
 const resolved=parsePlayerCatalogParams(resolvePlayerSearch(parsed,entities,plan.remainder&&!plan.literal?catalogueClubSearchAliases(plan.remainder):[]))
 if(resolved.search&&input.sort===undefined)resolved.sort='relevance'
 return resolved
}

export async function getPlayers(
  input: GetPlayersParams = {},
  scope?: PlayerReadScope,
): Promise<PlayersPage> {
  const keyScope = {clubId:scope?.clubId,nationalities:scope?.nationalities,playerIds:scope?.playerIds,
    verifiedClubRoster:Boolean(scope?.verifiedClubRoster),locale:scope?.locale ?? 'pt',skipEconomics:Boolean(scope?.skipEconomics),publicSearch:Boolean(scope?.publicSearch)}
  const keyParams = parsePlayerCatalogParams(input)
  if (!keyParams.membershipContext && keyParams.economicContext !== 'REAL') keyParams.membershipContext = 'GAME'
  return projectPublicRead('players:page', [GLOBAL_SEARCH_VERSION,keyParams,keyScope], async () => uncachedGetPlayers(await resolvePlayerSearchParams(input),scope))
}

async function uncachedGetPlayers(
  input: GetPlayersParams = {},
  scope?: PlayerReadScope,
): Promise<PlayersPage> {
  const read = () => readCatalogueQuery(() => readPlayersPage(input, scope))
  return scope?.publicSearch ? readConcurrentPlayerPages(JSON.stringify([input, scope]), read) : read()
}

async function readPlayersPage(
  input: GetPlayersParams,
  scope?: PlayerReadScope,
): Promise<PlayersPage> {
  const economicsEnabled = fc27PublicationReady(FC27_POLICY)
  const params = effectiveEconomicParams(parsePlayerCatalogParams(input), economicsEnabled)
  if(params.clubSearch||params.leagueSearch){
    const options=await getSearchEntities(params.membershipContext??params.economicContext??'GAME')
    scope={...scope,...(params.clubSearch?{searchClubIds:resolveEntityMatches(options.clubs,params.clubSearch).map(c=>c.id)}:{}),
      ...(params.leagueSearch?{searchLeagueSlugs:resolveEntityMatches(options.leagues,params.leagueSearch).map(l=>l.slug)}:{})}
  }
  const selection = params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' ? selectedEaCatalog() : null
  const realEaRatings = !selection && selectedEaCatalog() !== null &&
    (params.membershipContext === 'REAL' || params.economicContext === 'REAL') &&
    (params.minOverall !== undefined || params.maxOverall !== undefined || params.minPotential !== undefined ||
      params.maxPotential !== undefined || params.sort.startsWith('overall-') || params.sort.startsWith('potential-'))
  // These native page queries do not consume a joint membership predicate.
  // Read the indexed page first, then authenticate/enrich only its identities.
  // Membership/loan/national-side and economic filters keep the full reader.
  const pageBeforeJoint=!!selection&&(!scope?.playerIds||scope.publicSearch)&&!scope?.verifiedClubRoster&&
    !params.clubState&&!params.parentClub&&!params.nationalTeam&&!hasEconomicFilters(params)
  // ID-scoped consumers need only these bodies and views. The shared reader
  // still authenticates the entire approved index before resolving the subset.
  let joint: Map<string, JointSelection>
  let directory:ReadonlyMap<string,DirectoryJointSelection>|null=null
  if(pageBeforeJoint){
    joint=new Map()
  } else if (scope?.playerIds && jointReadConfiguration(globalThis.process?.env)) {
    const scopedIdentities = await prisma.player.findMany({
      where: { eaImportVisibility: "PUBLIC", id: { in: scope.playerIds } },
      select: { externalId: true },
    })
    joint = await (await import("./jointTransferRead.server")).readJointTransferSelections(scopedIdentities.map(player => player.externalId))
  } else {
    if(publicRootProofScope()){
      directory=await (await import('./publicMembershipDirectory.server')).readPublicMembershipDirectory()
      joint=new Map()
    }else joint = await readDirectoryJointSelections()
  }
  const views=(eaId:string|null)=>directory?.get(eaId??'')?.views??joint.get(eaId??'')?.views
  const { page, pageSize } = params

  const skip =
    (page - 1) *
    pageSize

  const where:
    Prisma.PlayerWhereInput = {
      eaImportVisibility: "PUBLIC",
      ...(scope?.clubId ? { AND: [{clubId: scope.clubId}] } : {}),
      ...(scope?.searchClubIds ? {clubId:{in:scope.searchClubIds}} : {}),
      ...(scope?.playerIds ? { id: { in: scope.playerIds } } : {}),
      ...(scope?.nationalities ? { nationality: { in: scope.nationalities } } : {}),
    }
  const nativeNgfa = params.membershipContext!=='REAL'&&params.clubState==='FREE_AGENT'&&!params.currentClub&&!params.clubSearch&&!params.leagueSearch&&!params.parentClub&&!params.nationalTeam&&!params.league&&!scope?.clubId
  let fcIqIds: string[] | undefined
  if (params.fcIq !== undefined) {
    const ids = fcIqFilterIds(params.fcIq, params.membershipContext === 'REAL' || params.economicContext === 'REAL' ? 'REAL' : 'GAME', params.fcIqLevel)
    const codes = new Set(fcIqMatchingCodes(params.fcIq, params.fcIqLevel))
    const { withPrismaReadOnly } = await import('../lib/prismaReadOnly')
    const candidates = ids.length ? await withPrismaReadOnly(prisma, tx => tx.player.findMany({ where: { externalId: { in: ids }, eaImportVisibility: 'PUBLIC' }, select: { id: true, externalId: true, dateOfBirth: true } })) : []
    fcIqIds = candidates.filter(p => readFcIq(p)?.roles.some(role => codes.has(role.code))).map(p => p.externalId!)
    where.externalId = { in: fcIqIds }
  }
  const approvedRealSearch = scope?.publicSearch && params.membershipContext === "REAL"
  if (!approvedRealSearch && !joint.size && !directory?.size && !nativeNgfa && !selection && (params.currentClub || params.parentClub || params.clubState || params.nationalTeam ||
      params.membershipContext && !scope?.nationalities && !scope?.playerIds))
    return { players: [], total: 0, page: params.page, pageSize: params.pageSize, totalPages: 1 }
  if (params.playStyle) {
    where.playStyles = { some: { playStyle: { code: params.playStyle }, ...(params.playStyleLevel ? { level: params.playStyleLevel } : {}) } }
  }

  /* ========================================
     SEARCH
  ======================================== */

  const search =
    params.search?.trim()

  if (search) {
    where.OR = [
      {
        name: {
          contains:
            search,

          mode:
            "insensitive",
        },
      },

    ]
  }

  /* ========================================
     POSITION
  ======================================== */

  if (
    params.position
  ) {
    where.AND = [{ OR: [{ position: params.position }, { secondaryPositions: { has: params.position } }, { secondaryPosition: params.position }] }]
  }
  if(params.positions){const values=params.positions.split(',');where.AND=[...(Array.isArray(where.AND)?where.AND:where.AND?[where.AND]:[]),{OR:[{position:{in:values}},{secondaryPosition:{in:values}},{secondaryPositions:{hasSome:values}}]}]}

  /* ========================================
     LEAGUE
  ======================================== */

  if (
    params.league
  ) {
    where.club = {
      is: {
        league: {
          is: {
            slug:
              params.league,
          },
        },
      },
    }
  }

  if (params.nationality) where.nationality = { in: [params.nationality, ...nationalityFilterAliases(params.nationality)] }
  if (params.preferredFoot) where.preferredFoot = params.preferredFoot
  if (params.minHeight !== undefined || params.maxHeight !== undefined) where.height = {
    ...(params.minHeight === undefined ? {} : { gte: params.minHeight }), ...(params.maxHeight === undefined ? {} : { lte: params.maxHeight }) }
  if (params.minSkillMoves !== undefined) where.skillMoves = { gte: params.minSkillMoves }
  if (params.minWeakFoot !== undefined) where.weakFootAbility = { gte: params.minWeakFoot }

  /* ========================================
     AGE
  ======================================== */

  if (
    params.maxAge !== undefined
  ) {
    where.dateOfBirth = {
      gte:
        getBirthDateForMaxAge(
          params.maxAge
        ),
    }
  }

  if (params.minAge !== undefined) {
    const today = new Date()
    const end = new Date(Date.UTC(today.getUTCFullYear() - params.minAge, today.getUTCMonth(), today.getUTCDate(), 23, 59, 59, 999))
    where.dateOfBirth = { ...(typeof where.dateOfBirth === 'object' ? where.dateOfBirth : {}), lte: end }
  }

  /* ========================================
     OVERALL
  ======================================== */

  if (
    params.minOverall !== undefined
  ) {
    where.officialOverall = {
      gte:
        params.minOverall,
    }
  }

  if (params.maxOverall !== undefined) where.officialOverall = {
    ...(typeof where.officialOverall === 'object' ? where.officialOverall : {}), lte: params.maxOverall,
  }

  /* ========================================
     POTENTIAL
  ======================================== */

  if (!selection && (params.minPotential !== undefined || params.maxPotential !== undefined)) {
    const existing = where.AND === undefined ? [] : Array.isArray(where.AND) ? where.AND : [where.AND]
    where.AND = [...existing, potentialWhere(params.minPotential, params.maxPotential)]
  }

  /* ========================================
     MARKET VALUE
  ======================================== */

  if (
    params.minValue !== undefined || params.maxValue !== undefined
  ) {
    const estimates = await prisma.$queryRaw<{ contentHash: string }[]>(currentEstimateHashesSql(params.minValue, params.maxValue))
    applyMarketValueWhere(where, params.minValue, params.maxValue, estimates.map(row => row.contentHash))
  }

  /* ========================================
     ATTRIBUTES
  ======================================== */

  const hasAttributeFilters =
    params.minPace !== undefined ||
    params.minShooting !== undefined ||
    params.minPassing !== undefined ||
    params.minDribbling !== undefined ||
    params.minDefending !== undefined ||
    params.minPhysical !== undefined

  if (
    hasAttributeFilters
  ) {
    where.attributes = {
      is: {
        ...(params.minPace !== undefined
          ? {
              pace: {
                gte:
                  params.minPace,
              },
            }
          : {}),

        ...(params.minShooting !== undefined
          ? {
              shooting: {
                gte:
                  params.minShooting,
              },
            }
          : {}),

        ...(params.minPassing !== undefined
          ? {
              passing: {
                gte:
                  params.minPassing,
              },
            }
          : {}),

        ...(params.minDribbling !== undefined
          ? {
              dribbling: {
                gte:
                  params.minDribbling,
              },
            }
          : {}),

        ...(params.minDefending !== undefined
          ? {
              defending: {
                gte:
                  params.minDefending,
              },
            }
          : {}),

        ...(params.minPhysical !== undefined
          ? {
              physical: {
                gte:
                  params.minPhysical,
              },
            }
          : {}),
      },
    }
  } else if (!scope?.publicSearch) {
    const previous = where.AND ? Array.isArray(where.AND) ? where.AND : [where.AND] : []
    where.AND = [...previous, { OR: [
      { attributes: { isNot: null } },
      { position: 'GOL', goalkeeperAttributes: { isNot: null } },
    ] }]
  }

  /* ========================================
     QUERY
  ======================================== */

  const projectedIds = new Set([...joint].filter(([, s]) => s.views.game?.displayContext === "FUTSCOUT_PROJECTED").map(([id]) => id))
  const pendingGameLoans = new Set([...joint].filter(([, s]) => s.views.game?.loanStatus === "PENDING_VERIFICATION").map(([id]) => id))
  const activeLoans = new Set(params.clubState === "LOAN" ? [...joint].flatMap(([id, s]) => {
    const loan = params.membershipContext === "REAL" ? s.views.real?.loanStatus : s.views.game?.loanStatus
    return loan === "ACTIVE" || loan === "ACTIVE_IN_SNAPSHOT" ? [id] : []
  }) : [])
  const jointFilter = (joint.size || directory?.size || approvedRealSearch) && !scope?.verifiedClubRoster ? directory
    ? (await import('../lib/jointTransferCatalog')).jointDirectoryCatalogFilter([...directory.values()],params,scope)
    : (await import("../lib/jointTransferCatalog")).jointCatalogFilter([...joint.values()].filter(s => params.membershipContext === "REAL" ? s.views.real : s.views.game).map(s => s.payload), params, scope, projectedIds, pendingGameLoans, activeLoans) : null
  if (jointFilter) {
    const nativeBranch:Prisma.PlayerWhereInput={eaFreeAgentEvidence:'CONFIRMED',clubId:null,...(search?{OR:where.OR}:{})}
    delete where.clubId; delete where.club
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), ...(nativeNgfa?[{OR:[{AND:jointFilter.where},nativeBranch]}]:jointFilter.where)]
    if(nativeNgfa){const{Prisma:SqlPrisma}=await import('../app/generated/prisma/client');const match=search?SqlPrisma.sql`AND (p.name ILIKE ${'%'+search+'%'} OR p.nationality ILIKE ${'%'+search+'%'})`:SqlPrisma.sql``;jointFilter.sql=SqlPrisma.sql`((${jointFilter.sql}) OR (p."eaFreeAgentEvidence"='CONFIRMED' AND p."clubId" IS NULL ${match}))`}
  }else if(nativeNgfa){where.eaFreeAgentEvidence='CONFIRMED';where.clubId=null}
  let fcIqFilterSql: Prisma.Sql | undefined
  if (fcIqIds !== undefined) {
    const { Prisma: FcIqSql } = await import('../app/generated/prisma/client')
    fcIqFilterSql = FcIqSql.sql`p."externalId"=ANY(${fcIqIds}::text[])`
  }
  const realFreeAgentIds = scope?.publicSearch && params.membershipContext === "REAL" && params.sort.startsWith("value-")
    ? [...(directory??joint)].flatMap(([id, selected]) => selected.views.real?.clubState === "FREE_AGENT" ? [id] : []) : undefined
  const selectionQuery = (catalogParams: GetPlayersParams, count: boolean | "pageWithTotal" = false) => potentialPageSql(catalogParams, { ...scope, realFreeAgentIds },
    params.maxAge !== undefined ? getBirthDateForMaxAge(params.maxAge) : undefined, jointFilter?.sql, fcIqFilterSql, count)
  if (selection && !jointFilter && (params.parentClub || !nativeNgfa && params.clubState === 'FREE_AGENT' || params.clubState === 'UNKNOWN'))
    return { players: [], total: 0, page, pageSize, totalPages: 1 }

  if (economicsEnabled && hasEconomicFilters(params)) {
    const { withPrismaReadOnly } = await import('../lib/prismaReadOnly')
    const { readCatalogEconomics } = await import('./fc27CatalogRead.server')
    const selected = await withPrismaReadOnly(prisma, async tx => {
      // Bounded scalar scan, never full profiles/assets. It is intentionally gated
      // until the release rehearsal establishes its latency/query budget.
      const limit = 50_000
      const derived = params.sort.startsWith('potential-') || params.sort.startsWith('value-')
      const select = { id: true, externalId: true, name: true, position: true, dateOfBirth: true, officialOverall: true, club: { select: { id: true } } } as const
      let candidates
      if (derived || selection || approvedRealSearch || realEaRatings) {
        const ids = await tx.$queryRaw<{ id: string }[]>(selectionQuery({ ...params, page: 1, pageSize: limit + 1 }))
        const rows = await tx.player.findMany({ where: { id: { in: ids.map(r => r.id) } }, select })
        const byId = new Map(rows.map(r => [r.id, r]))
        candidates = ids.flatMap(r => byId.has(r.id) ? [byId.get(r.id)!] : [])
      } else candidates = await tx.player.findMany({ where, select, take: limit + 1,
        orderBy: [...getPlayerOrderBy(economicSort(params.sort) ? 'overall-desc' : params.sort), { id: 'asc' }] })
      if (candidates.length > limit) throw Error('FC27_CATALOG_CANDIDATE_LIMIT')
      const economicNativeIds = candidates.map(p => p.externalId).filter(id => canReadClubContexts(id, globalThis.process?.env))
      const economicNative = economicNativeIds.length
        ? await (await import('./playerClubContexts')).readPlayerClubContextsBatch(economicNativeIds, tx) : new Map()
      const values = await readCatalogEconomics(tx, candidates.map(p => ({ ...p,
        confirmedRealClub: views(p.externalId)?.real?.playingClub?.name ?? economicNative.get(p.externalId ?? "")?.real?.club?.name,
        realState: views(p.externalId)?.real?.clubState ?? economicNative.get(p.externalId ?? "")?.real?.status,
        retiredConfirmed: views(p.externalId)?.real?.clubState === "RETIRED" || economicNative.get(p.externalId ?? "")?.real?.status === "RETIRED",
        gameEconomicsExcluded: zeroGameFreeAgentEconomics({ transferContexts: views(p.externalId), clubContexts: economicNative.get(p.externalId ?? ""), gameRosterMembership: selectedRosterMembership(selectedEaPlayer(p)) }, "GAME"),
        freeAgentConfirmed: confirmedEconomicFreeAgent({ transferContexts: views(p.externalId),
          clubContexts: economicNative.get(p.externalId ?? ""), gameRosterMembership: selectedRosterMembership(selectedEaPlayer(p)) }, params.economicContext ?? params.membershipContext ?? 'GAME'),
      })), params.economicContext ?? params.membershipContext ?? 'GAME', scope?.locale)
      const matches = candidates.filter(p => matchesCatalogEconomics(values.get(p.id), params))
      if (economicSort(params.sort)) matches.sort((a, b) => compareCatalogEconomics(values.get(a.id), values.get(b.id), params.sort))
      const ids = matches.slice(skip, skip + pageSize).map(p => p.id)
      const rows = await tx.player.findMany({ where: { id: { in: ids } }, include: playerInclude })
      const byId = new Map(rows.map(r => [r.id, r]))
      return { total: matches.length, rows: ids.flatMap(id => byId.has(id) ? [byId.get(id)!] : []), values }
    })
    const mapped = await mapPlayersWithBrandAssets(selected.rows, false, params.membershipContext ?? params.economicContext ?? "GAME", directory?undefined:joint, scope?.locale)
    return { players: mapped.map(p => ({ ...p, careerEconomicCells: selected.values.get(p.id)?.cells })),
      total: selected.total, page, pageSize, totalPages: Math.max(1, Math.ceil(selected.total / pageSize)) }
  }

  const readPageById = async (ids: string[]) => {
    if (!ids.length) return []
    const rows = await prisma.player.findMany({
      where: { eaImportVisibility: "PUBLIC", id: { in: ids } }, include: playerInclude,
    })
    const byId = new Map(rows.map(row => [row.id, row]))
    return ids.flatMap(id => byId.has(id) ? [byId.get(id)!] : [])
  }
  const [total, databasePlayers] = selection || approvedRealSearch || realEaRatings ? await (async () => {
    // Bind Real membership sets as arrays instead of expanding every player
    // into a separate placeholder in the selected and approved-club branches.
    const pageRows = await prisma.$queryRaw<{ id: string | null; total: number }[]>(selectionQuery(params, "pageWithTotal"))
    const ids = pageRows.flatMap(row => row.id === null ? [] : [row.id])
    return [pageRows[0]?.total ?? 0, await readPageById(ids)] as const
  })() : await Promise.all([
    prisma.player.count({ where }),
    params.sort.startsWith("potential-") || params.sort.startsWith("value-") ? (async () => {
      const ids = await prisma.$queryRaw<{ id: string }[]>(selectionQuery(params))
      return readPageById(ids.map(row => row.id))
    })() : prisma.player.findMany({
      where, include: playerInclude, orderBy: getPlayerOrderBy(params.sort), skip, take: pageSize,
    }),
  ])

  const totalPages =
    Math.max(
      Math.ceil(
        total /
          pageSize
      ),
      1
    )

  if(pageBeforeJoint&&databasePlayers.length&&jointReadConfiguration(globalThis.process?.env)){
    joint=await (await import('./jointTransferRead.server')).readJointTransferSelections(databasePlayers.map(player=>player.externalId))
  }

  return {
    players: await mapPlayersWithBrandAssets(
      databasePlayers, !scope?.skipEconomics, params.membershipContext ?? params.economicContext ?? "GAME", directory?undefined:joint, scope?.locale,
    ),

    total,

    page,

    pageSize,

    totalPages,
  }
}

/* ========================================
   BUSCAR LIGAS
======================================== */

export async function getLeagues() {
  return readCatalogueQuery(() => prisma.league.findMany({
    where: { clubs: { some: { eaImportVisibility: "PUBLIC" } } },
    select: {
      id: true,
      name: true,
      slug: true,
    },

    orderBy: {
      name:
        "asc",
    },
  }))
}

const pendingSearchOptions=concurrentCatalogueReads<ClubCatalogueContext,Awaited<ReturnType<typeof readPlayerSearchOptions>>>(2)
export function getPlayerSearchOptions(context: ClubCatalogueContext) {
  return projectPublicRead('search:options', [context], () => uncachedGetPlayerSearchOptions(context))
}

function uncachedGetPlayerSearchOptions(context: ClubCatalogueContext) {
  return pendingSearchOptions(context,()=>readPlayerSearchOptions(context))
}
async function readPlayerSearchOptions(context: ClubCatalogueContext) {
  const membership = await getClubMembershipIndex(context)
  const clubs = await readCatalogueQuery(() => prisma.club.findMany({
    where: { id: { in: [...membership.keys()] }, eaImportVisibility: "PUBLIC" },
    select: { id: true, name: true, league: { select: { id: true, name: true, slug: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  }))
  return {
    clubs: clubs.map(({ id, name, league }) => ({ id, name, league: league.slug })),
    leagues: [...new Map(clubs.map(({ league }) => [league.id, league])).values()].sort((a, b) => a.name.localeCompare(b.name)),
  }
}

/* ========================================
   FUNÇÃO LEGADA
======================================== */

export async function getAllPlayers(): Promise<
  Player[]
> {
  const databasePlayers =
    await prisma.player.findMany({
      where: { eaImportVisibility: "PUBLIC" },
      include:
        playerInclude,

      orderBy: {
        name:
          "asc",
      },
    })

  // This legacy bulk helper is not a salary export endpoint.
  return mapPlayersWithBrandAssets(databasePlayers, false)
}

export function getTransferMarketPlayers(input: GetPlayersParams = {}) {
  return getPlayers({ ...input, membershipContext: "GAME", clubState: "FREE_AGENT", currentClub: undefined, parentClub: undefined })
}

/* ========================================
   PLAYER BY SLUG
======================================== */

export async function getSimilarGamePlayers(player: Pick<Player, "id" | "position" | "baseOverall" | "secondaryPosition" | "secondaryPositions">) {
  return projectPublicRead('players:similar', [player], () => uncachedGetSimilarGamePlayers(player))
}

async function uncachedGetSimilarGamePlayers(player: Pick<Player, "id" | "position" | "baseOverall" | "secondaryPosition" | "secondaryPositions">) {
  const { positions, related } = gameComparisonPositions(player)
  const candidates = await prisma.player.findMany({
    where: {
      id: { not: player.id },
      eaImportVisibility: "PUBLIC",
      externalId: { not: null },
      position: { in: [...positions, ...related] },
      officialOverall: { gte: Math.max(1, player.baseOverall - 7), lte: player.baseOverall + 7 },
    },
    select: {
      id: true, externalId: true, slug: true, name: true, imageUrl: true, officialOverall: true, potential: true,
      currentFutscoutPotential: futscoutPotentialReadSelect,
      position: true, secondaryPosition: true, secondaryPositions: true,
    },
  })
  return selectSimilarGamePlayers({ ...player, officialOverall: player.baseOverall }, candidates)
    .map(({ currentFutscoutPotential, ...candidate }) => ({ ...candidate,
      potential: readFutscoutPotential({ externalId: candidate.externalId, potential: candidate.potential, currentFutscoutPotential }).potential,
    }))
}

const readConcurrentPlayerProfiles = concurrentCatalogueReads<string, PlayerProfile | null>(64)

export const getPlayerBySlug = cache((slug: string) =>
  projectPublicRead('player:game', [slug], () => readConcurrentPlayerProfiles(slug, () => readGameProfile(slug))))

async function readGameProfile(slug: string): Promise<PlayerProfile | null> {
  const databasePlayer = await readPublicPlayerBySlug(prisma, slug, playerInclude)

  if (
    !databasePlayer || databasePlayer.eaImportVisibility !== "PUBLIC"
  ) {
    return null
  }

  const clubs = await selectedClubBindings([databasePlayer])
  const profile = mapDatabasePlayerProfile(selectedDatabasePlayer(databasePlayer, clubs))
  if (profile.status === "incomplete") return { ...profile, eaAvailability: selectedAvailability(selectedEaPlayer(databasePlayer)) }
  // Reuse the same bounded native/joint reads as cards; do not query the pilot twice.
  const [player] = await mapPlayersWithBrandAssets([databasePlayer], false, "GAME", undefined, "pt", clubs)
  const gameWage = readGenericGameWage(databasePlayer)
  if (gameWage) player.wage = gameWage
  if (player.eaAvailability || player.transferContexts?.game) return { status: "ready", player }
  return { status: "ready", player: player.clubContexts ? { ...player,
    // Legacy league belongs to the legacy club projection, not this selected snapshot.
    league: null, leagueSlug: null, leagueAsset: null, leagueLogoUrl: null } : player }
}

/* ========================================
   FEATURED
======================================== */

async function selectFeaturedPlayerIds(): Promise<string[]> {
  const [result] = await prisma.$queryRaw<{ ids: string[] }[]>(featuredPlayerIdsSql())
  return [...new Set(result.ids)]
}

const readConcurrentFeatured = concurrentCatalogueReads<"pt" | "en", Player[]>(2)

export function getFeaturedPlayers(locale: "pt" | "en" = "pt") {
  return projectPublicRead('players:featured', [locale], () => uncachedGetFeaturedPlayers(locale))
}

function uncachedGetFeaturedPlayers(locale: "pt" | "en" = "pt") {
  return readConcurrentFeatured(locale, () => readFeaturedPlayers(locale))
}

async function readFeaturedPlayers(locale: "pt" | "en"): Promise<Player[]> {
  const selectedIds = await selectFeaturedPlayerIds()
  const selectedRows = selectedIds.length ? await prisma.player.findMany({
    where: { eaImportVisibility: "PUBLIC", id: { in: selectedIds } }, include: playerInclude,
  }) : []
  const byId = new Map(selectedRows.map(row => [row.id, row]))
  const uniquePlayers = selectedIds.map(id => byId.get(id)).filter((row): row is (typeof selectedRows)[number] => Boolean(row))

  if (
    uniquePlayers.length <
    20
  ) {
    const existingIds =
      uniquePlayers.map(
        (player) =>
          player.id
      )

    const ids = await prisma.$queryRaw<{ id: string }[]>(potentialPageSql({
      sort: "overall-desc", pageSize: 20 - uniquePlayers.length,
    }, { excludeIds: existingIds }))
    const rows = await prisma.player.findMany({
      where: { eaImportVisibility: "PUBLIC", id: { in: ids.map(row => row.id) } }, include: playerInclude,
    })
    const byId = new Map(rows.map(row => [row.id, row]))
    const remaining = ids.flatMap(({ id }) => byId.has(id) ? [byId.get(id)!] : [])
    uniquePlayers.push(
      ...remaining
    )
  }

  return mapPlayersWithBrandAssets(uniquePlayers.slice(0, 20), true, "GAME", undefined, locale)
}
