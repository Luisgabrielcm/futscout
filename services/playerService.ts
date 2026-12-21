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
import { FC27_POLICY, fc27PublicationReady, type CareerEconomicView } from "../lib/fc27Economics"
import { effectiveEconomicParams, hasEconomicFilters, economicSort, matchesCatalogEconomics, compareCatalogEconomics } from "../lib/fc27CatalogEconomics"
import { canReadClubContexts } from "../lib/clubContextReadGate"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { displayedGameMembership } from "../lib/realGameProjection"
import type { JointSelection } from "./jointTransferRead.server"

import { prisma } from "../lib/prisma"
import { parsePlayerCatalogParams } from "../lib/playerCatalogParams"
import { getPlayerOrderBy } from "../lib/playerCatalogOrder"
import { nationalitySearchAliases } from "../lib/nationalitySearch"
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
import { potentialWhere, potentialPageSql, readCatalogueQuery } from "../lib/futscoutPotential/catalog"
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
import { readReviewedRealClub } from './realEconomicGapReferences.server'
import { reviewedRealMarketCell } from '../lib/realEconomicGaps'
import { getClubMembershipIndex, readDirectoryJointSelections, type ClubCatalogueContext } from "./clubMembershipCatalog.server"

type DirectoryPlayer = Parameters<typeof mapDatabasePlayer>[0] & {
  approvedCurrentClub?: Prisma.PlayerGetPayload<{ include: Pick<typeof playerInclude, "approvedCurrentClub"> }>["approvedCurrentClub"]
}

async function mapPlayersWithBrandAssets(databasePlayers: DirectoryPlayer[], withWage = true,
  context: "GAME" | "REAL" = "GAME", existingSelections?: Map<string, JointSelection>, locale: "pt" | "en" = "pt"): Promise<Player[]> {
  const baseById = new Map(databasePlayers.map(player => [player.id, player]))
  if (context === 'GAME' && selectedEaCatalog()) {
    const clubs = await selectedClubBindings(databasePlayers)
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
  const [assets, manual, research, native] = await Promise.all([getBrandAssetsForEntities({
    context,
    clubIds: [...approvedClubs.map(([, club]) => club.id), ...databasePlayers.flatMap(player => player.club?.id ? [player.club.id] : []), ...[...joint.values()].flatMap(s => [s.payload.jointTransfer.game.club?.id, s.payload.gameClubSnapshot?.membership.club?.id, s.payload.jointTransfer.real?.club?.id].filter((v): v is string => !!v))],
    leagueIds: [...approvedClubs.map(([, club]) => club.league.id), ...databasePlayers.flatMap(player => player.club?.league.id ? [player.club.league.id] : []), ...[...joint.values()].flatMap(s => [s.payload.jointTransfer.game.club?.league?.id, s.payload.gameClubSnapshot?.membership.club?.league?.id, s.payload.jointTransfer.real?.club?.league?.id].filter((v): v is string => !!v))],
  }),
    withWage ? readManualEconomics(databasePlayers.map(player => player.id)) : Promise.resolve(new Map()),
    withWage ? readResearchEconomics(databasePlayers.map(player => player.id)) : Promise.resolve(new Map()),
    nativeIds.length ? (await import("./playerClubContexts")).readPlayerClubContextsBatch(nativeIds) : Promise.resolve(new Map()),
  ])
  let fc27 = new Map<string, CareerEconomicView>()
  if (withWage && fc27PublicationReady(FC27_POLICY)) {
    const { withPrismaReadOnly } = await import("../lib/prismaReadOnly")
    const { readFC27EconomicBatch } = await import("./fc27EconomicRead.server")
    fc27 = await withPrismaReadOnly(prisma, tx => readFC27EconomicBatch(tx, databasePlayers.map(p => p.id), context))
  }
  const apply = joint.size ? (await import("./jointTransferRead.server")).applyJointPlayerPresentation : null
  return databasePlayers.map(databasePlayer => {
    const selected = context === 'GAME' ? selectedEaPlayer(databasePlayer) : null
    const player = { ...mapDatabasePlayer(databasePlayer), ...readFutscoutPotential(databasePlayer, context), ...readEconomicMarketValue(databasePlayer), transferContext:context,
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
      if (selected) {
        shown.clubShirtNumber = selectedClubShirt(selected.club, shown.club?.eaId)
        shown.gameMarketReference = publishedGameMarketReference(selected, shown.marketValueReadState ?? "", locale)
      }
      const knownStyles = selectedGameStyles(selected)
      const visual = applyOfficialGameVisuals(knownStyles === null ? shown : { ...shown, playStyles: knownStyles }, context)
      if (!selected || (!selected.gameName && !selected.gameBirthDate && !selected.gameNationality)) return visual
      return { ...visual, name: selected.gameName ?? visual.name,
        nationality: selected.gameNationality ?? visual.nationality,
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
  jointFilterClubs?: { id: string; name: string }[]
  jointFilterNations?: { eaTeamId: string; name: string }[]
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

type PlayerReadScope = { clubId?: string; nationalities?: string[]; playerIds?: string[]; verifiedClubRoster?: boolean; locale?: "pt" | "en"; publicSearch?: boolean; skipEconomics?: boolean }

export async function getPlayers(
  input: GetPlayersParams = {},
  scope?: PlayerReadScope,
): Promise<PlayersPage> {
  return readCatalogueQuery(() => readPlayersPage(input, scope))
}

async function readPlayersPage(
  input: GetPlayersParams,
  scope?: PlayerReadScope,
): Promise<PlayersPage> {
  const economicsEnabled = fc27PublicationReady(FC27_POLICY)
  const params = effectiveEconomicParams(parsePlayerCatalogParams(input), economicsEnabled)
  const selection = params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' ? selectedEaCatalog() : null
  const joint = scope?.verifiedClubRoster && (params.membershipContext === "REAL" || params.economicContext === "REAL")
    ? await readDirectoryJointSelections()
    : jointReadConfiguration(globalThis.process?.env) ? await (await import("./jointTransferRead.server")).readJointTransferSelections() : new Map<string, JointSelection>()
  const { page, pageSize } = params

  const skip =
    (page - 1) *
    pageSize

  const where:
    Prisma.PlayerWhereInput = {
      eaImportVisibility: "PUBLIC",
      ...(scope?.clubId ? { clubId: scope.clubId } : {}),
      ...(scope?.playerIds ? { id: { in: scope.playerIds } } : {}),
      ...(scope?.nationalities ? { nationality: { in: scope.nationalities } } : {}),
    }
  const nativeNgfa = params.membershipContext!=='REAL'&&params.clubState==='FREE_AGENT'&&!params.currentClub&&!params.parentClub&&!params.nationalTeam&&!params.league&&!scope?.clubId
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
  if (!approvedRealSearch && !joint.size && !nativeNgfa && !selection && (params.currentClub || params.parentClub || params.clubState || params.nationalTeam ||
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

      {
        nationality: {
          contains:
            search,

          mode:
            "insensitive",
        },
      },

      {
        club: {
          is: {
            name: {
              contains:
                search,

              mode:
                "insensitive",
            },
          },
        },
      },
    ]
    const aliases = nationalitySearchAliases(search)
    if (aliases.length) where.OR.push({ nationality: { in: aliases, mode: "insensitive" } })
  }

  /* ========================================
     POSITION
  ======================================== */

  if (
    params.position
  ) {
    where.AND = [{ OR: [{ position: params.position }, { secondaryPositions: { has: params.position } }, { secondaryPosition: params.position }] }]
  }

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
  const jointFilter = (joint.size || approvedRealSearch) && !scope?.verifiedClubRoster ? (await import("../lib/jointTransferCatalog")).jointCatalogFilter([...joint.values()].filter(s => params.membershipContext === "REAL" ? s.views.real : s.views.game).map(s => s.payload), params, scope, projectedIds, pendingGameLoans, activeLoans) : null
  if (jointFilter) {
    const nativeBranch:Prisma.PlayerWhereInput={eaFreeAgentEvidence:'CONFIRMED',clubId:null,...(search?{OR:where.OR}:{})}
    delete where.clubId; delete where.club; delete where.OR
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), ...(nativeNgfa?[{OR:[{AND:jointFilter.where},nativeBranch]}]:jointFilter.where)]
    if(nativeNgfa){const{Prisma:SqlPrisma}=await import('../app/generated/prisma/client');const match=search?SqlPrisma.sql`AND (p.name ILIKE ${'%'+search+'%'} OR p.nationality ILIKE ${'%'+search+'%'})`:SqlPrisma.sql``;jointFilter.sql=SqlPrisma.sql`((${jointFilter.sql}) OR (p."eaFreeAgentEvidence"='CONFIRMED' AND p."clubId" IS NULL ${match}))`}
  }else if(nativeNgfa){where.eaFreeAgentEvidence='CONFIRMED';where.clubId=null}
  let fcIqFilterSql: Prisma.Sql | undefined
  if (fcIqIds !== undefined) {
    const { Prisma: FcIqSql } = await import('../app/generated/prisma/client')
    fcIqFilterSql = FcIqSql.sql`p."externalId"=ANY(${fcIqIds}::text[])`
  }
  const realFreeAgentIds = scope?.publicSearch && params.membershipContext === "REAL" && params.sort.startsWith("value-")
    ? [...joint].flatMap(([id, selected]) => selected.views.real?.clubState === "FREE_AGENT" ? [id] : []) : undefined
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
      if (derived || selection || approvedRealSearch) {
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
        confirmedRealClub: joint.get(p.externalId ?? "")?.views.real?.playingClub?.name ?? economicNative.get(p.externalId ?? "")?.real?.club?.name,
        realState: joint.get(p.externalId ?? "")?.views.real?.clubState ?? economicNative.get(p.externalId ?? "")?.real?.status,
        retiredConfirmed: joint.get(p.externalId ?? "")?.views.real?.clubState === "RETIRED" || economicNative.get(p.externalId ?? "")?.real?.status === "RETIRED",
        gameEconomicsExcluded: zeroGameFreeAgentEconomics({ transferContexts: joint.get(p.externalId ?? "")?.views, clubContexts: economicNative.get(p.externalId ?? ""), gameRosterMembership: selectedRosterMembership(selectedEaPlayer(p)) }, "GAME"),
        freeAgentConfirmed: confirmedEconomicFreeAgent({ transferContexts: joint.get(p.externalId ?? "")?.views,
          clubContexts: economicNative.get(p.externalId ?? ""), gameRosterMembership: selectedRosterMembership(selectedEaPlayer(p)) }, params.economicContext ?? 'GAME'),
      })), params.economicContext ?? params.membershipContext ?? 'GAME', scope?.locale)
      const matches = candidates.filter(p => matchesCatalogEconomics(values.get(p.id), params))
      if (economicSort(params.sort)) matches.sort((a, b) => compareCatalogEconomics(values.get(a.id), values.get(b.id), params.sort))
      const ids = matches.slice(skip, skip + pageSize).map(p => p.id)
      const rows = await tx.player.findMany({ where: { id: { in: ids } }, include: playerInclude })
      const byId = new Map(rows.map(r => [r.id, r]))
      return { total: matches.length, rows: ids.flatMap(id => byId.has(id) ? [byId.get(id)!] : []), values }
    })
    const mapped = await mapPlayersWithBrandAssets(selected.rows, false, params.membershipContext ?? params.economicContext ?? "GAME", joint, scope?.locale)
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
  const [total, databasePlayers] = selection || approvedRealSearch ? await (async () => {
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

  return {
    ...(joint.size ? {
      jointFilterClubs: [...new Map([...joint.values()].flatMap(s => [s.views.game ? displayedGameMembership(s.payload, s.views.game) : null, s.views.real ? s.payload.jointTransfer.real : null].flatMap(m => m ? [m.club, m.parentClub].filter(c => c !== null).map(c => [c.id, { id: c.id, name: c.name }] as const) : []))).values()].sort((a, b) => a.name.localeCompare(b.name)),
      jointFilterNations: [...new Map([...joint.values()].flatMap(s => s.views.game ? s.payload.jointTransfer.game.nationalTeams.map(t => [t.eaTeamId, t] as const) : [])).values()],
    } : {}),
    players: await mapPlayersWithBrandAssets(
      databasePlayers, !scope?.skipEconomics, params.membershipContext ?? params.economicContext ?? "GAME", joint, scope?.locale,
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

export async function getPlayerSearchOptions(context: ClubCatalogueContext) {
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

export const getPlayerBySlug = cache(async function getPlayerBySlug(
  slug: string
): Promise<PlayerProfile | null> {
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
  const [player] = await mapPlayersWithBrandAssets([databasePlayer], false)
  const gameWage = readGenericGameWage(databasePlayer)
  if (gameWage) player.wage = gameWage
  if (player.eaAvailability || player.transferContexts?.game) return { status: "ready", player }
  return { status: "ready", player: player.clubContexts ? { ...player,
    // Legacy league belongs to the legacy club projection, not this selected snapshot.
    league: null, leagueSlug: null, leagueAsset: null, leagueLogoUrl: null } : player }
})

/* ========================================
   FEATURED
======================================== */

async function selectFeaturedPlayerIds(): Promise<string[]> {
  // Each query joins the selected roster. Avoid reserving four pooled connections
  // at once during a cold start, when profile verification also needs the pool.
  const elite = await prisma.$queryRaw<{ id: string }[]>(potentialPageSql({ sort: "overall-desc", pageSize: 8 }))
  const badForm = await prisma.$queryRaw<{ id: string }[]>(potentialPageSql({ minOverall: 84, sort: "overall-desc", pageSize: 4 }, { featured: "form" }))
  const bargainIds = await prisma.$queryRaw<{ id: string }[]>(potentialPageSql({ minOverall: 80, maxValue: 50_000_000, sort: "value-asc", pageSize: 4 }, { featured: "bargain" }))
  const prospectIds = await prisma.$queryRaw<{ id: string }[]>(potentialPageSql({ minPotential: 87, sort: "potential-desc", pageSize: 4 }))
  // Rank by the original four sources, but hydrate each player and its relations once.
  return Array.from(new Set([
    ...elite,
    ...badForm,
    ...bargainIds,
    ...prospectIds,
  ].map(row => row.id)))
}

export async function getFeaturedPlayers(locale: "pt" | "en" = "pt"): Promise<
  Player[]
> {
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
