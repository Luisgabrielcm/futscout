import { projectPublicRead } from './publicReadProjection.server'
import { selectedClubShirt } from "../lib/nativeFc27Profile"
import { publishedGameMarketReference } from "../lib/realEconomicGameFallback"
import { officialGamePortrait, officialGameClubAsset } from '../lib/officialGameVisuals'
import { selectedEaPlayer, selectedRosterMembership, selectedEaCatalog } from '../lib/selectedEaCatalog.server'
import { gameNationalityLabel } from '../lib/nationalityMembership'
import { profileNationalityPresentation } from './nationalityEvidence.server'
import { selectedAvailability, selectedKeeper, selectedClubBindings } from './selectedEaPlayerRead'
import { selectedGameStyles } from './selectedGameStyles'
import "server-only"
import { readFcIq } from './fcIqRead.server'
import { readPlayStyleAvailability } from './playStyleAvailabilityRead.server'
import { prisma } from "../lib/prisma"
import { readCatalogueQuery } from "../lib/prismaReadOnly"
import { calculateAge, mapPlayStyles } from "../mappers/mapDatabasePlayer"
import { FAVORITES_LIMIT, normalizePlayerSlugs } from "../lib/playerSelections"
import type { SelectedPlayer } from "../types/playerSelection"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { futscoutPotentialReadSelect, readFutscoutPotential } from "../lib/futscoutPotential/read"
import { economicMarketValueReadSelect, readEconomicMarketValue } from "../lib/economicData/read"
import { manualWage, readManualEconomics } from "./adminEconomic.server"
import { readResearchEconomics } from "./researchEconomicRead.server"
import { researchWage } from "../lib/researchEconomic"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { canReadClubContexts } from "../lib/clubContextReadGate"
import { readGenericGameWage } from "../lib/genericGameWage.server"
import { zeroGameSalary } from "../lib/publicEconomicOverlay"
import { FC27_POLICY, fc27PublicationReady, type CareerEconomicView, type CareerEconomicCells } from "../lib/fc27Economics"
import { projectFC27PublicEconomics } from "../lib/fc27PublicProjection"
import { zeroGameFreeAgentEconomics } from "../lib/publicEconomicOverlay"
import { confirmedEconomicFreeAgent } from "../lib/publicEconomicOverlay"
import { realGameEconomicReference } from "../lib/realEconomicGameFallback"
import type { ComparisonContext } from "../lib/comparisonNavigation"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
const selectedReads=concurrentCatalogueReads<string,SelectedPlayer[]>(128)

export function getSelectedPlayers(input: unknown, limit: 2 | typeof FAVORITES_LIMIT = FAVORITES_LIMIT, locale: "pt" | "en" = "pt"): Promise<SelectedPlayer[]> {
  return readCatalogueQuery(() => readSelectedPlayers(input,limit,locale))
}

async function readSelectedPlayerRows(input: unknown, limit: 2 | typeof FAVORITES_LIMIT, includeStatistics: boolean) {
  const slugs = normalizePlayerSlugs(input, limit)
  if (!slugs.length) return []
  return prisma.player.findMany({
    where: { eaImportVisibility: "PUBLIC", slug: { in: slugs } }, take: slugs.length,
    select: {
      id: true, apiFootballId: true, ...(includeStatistics?{realLifeStats:{orderBy:[{season:"desc" as const},{id:"asc" as const}]}}:{}), externalId: true, slug: true, name: true, position: true, dateOfBirth: true,
      nationality: true, secondaryPosition: true, secondaryPositions: true,
      imageUrl: true, officialOverall: true, dynamicOverall: true, potential: true,
      currentFutscoutPotential: futscoutPotentialReadSelect,
      economicCurrents: economicMarketValueReadSelect, form: true, club: { select: { id: true, name: true, slug: true, league: { select: { id: true, name: true, slug: true } } } },
      attributes: true,
      goalkeeperAttributes: { select: { diving: true, handling: true, kicking: true, positioning: true, reflexes: true } },
      playStyles: { select: { id: true, playerId: true, level: true, playStyle: { select: { id: true, code: true, name: true, description: true } } } },
    },
  })
}

async function readSelectedPlayers(input: unknown, limit: 2 | typeof FAVORITES_LIMIT, locale: "pt" | "en", includeStatistics = false): Promise<SelectedPlayer[]> {
  const slugs=normalizePlayerSlugs(input,limit)
  return projectSelectedPlayers(await readSelectedPlayerRows(slugs,limit,includeStatistics),slugs,locale,includeStatistics)
}

async function projectSelectedPlayers(rows:Awaited<ReturnType<typeof readSelectedPlayerRows>>,slugs:string[],locale:'pt'|'en',includeStatistics:boolean):Promise<SelectedPlayer[]> {
  if (!rows.length) return []
  const nativeIds = rows.map(row => row.externalId).filter(id => canReadClubContexts(id, globalThis.process?.env))
  const readEconomics=async()=>{
    if(!fc27PublicationReady(FC27_POLICY))return new Map<string,CareerEconomicView>()
    const {withPrismaReadOnly}=await import('../lib/prismaReadOnly')
    const {readFC27EconomicBatch}=await import('./fc27EconomicRead.server')
    return withPrismaReadOnly(prisma,tx=>readFC27EconomicBatch(tx,rows.map(row=>row.id),'GAME'))
  }
  const [selectedClubs, joint, statistics, concurrentEconomics] = await Promise.all([
    selectedClubBindings(rows),
    jointReadConfiguration(globalThis.process?.env)
      ? (await import("./jointTransferRead.server")).readJointTransferSelections(rows.map(row => row.externalId))
      : Promise.resolve(new Map()),
    (async()=>{
      const result=new Map<string,import('../lib/publicSeasonStatistics').PublicSeasonStatistic[]>()
      if(includeStatistics){
        const {projectPlayerRealStatistics}=await import('./realStatisticsRead.server')
        const {publicSeasonStatistics}=await import('../lib/publicSeasonStatistics')
        for(const [id,values]of await projectPlayerRealStatistics(rows))result.set(id,publicSeasonStatistics(values))
      }
      return result
    })(),
    includeStatistics?readEconomics():undefined,
  ])
  const jointClubs = [...joint.values()].flatMap(selection => {
    const club = selection.views.game?.playingClub as import("../lib/jointTransferContexts").BoundClub | undefined
    return club ? [club] : []
  })
  const [assets, manual, research, native] = await Promise.all([
    getBrandAssetsForEntities({ context: "GAME",
      clubIds: [...rows.flatMap(row => row.club?.id ? [row.club.id] : []), ...Array.from(selectedClubs.values()).flatMap(club => club.id ? [club.id] : []), ...jointClubs.map(club => club.id)],
      leagueIds: [...rows.flatMap(row => row.club?.league?.id ? [row.club.league.id] : []), ...Array.from(selectedClubs.values()).flatMap(club => club.league?.id ? [club.league.id] : []), ...jointClubs.flatMap(club => club.league ? [club.league.id] : [])],
    }),
    readManualEconomics(rows.map(row => row.id)),
    readResearchEconomics(rows.map(row => row.id)),
    nativeIds.length ? (await import("./playerClubContexts")).readPlayerClubContextsBatch(nativeIds) : Promise.resolve(new Map()),
  ])
  // Preserve Game's validated acquisition order; parallel economics is needed
  // only by the expanded Real statistical comparison.
  const fc27=concurrentEconomics??await readEconomics()
  const bySlug = new Map(rows.map((row) => [row.slug, row]))
  return slugs.flatMap((slug) => {
    const row = bySlug.get(slug)
    if (!row) return []
    const game = selectedEaPlayer(row)
    const gameRosterMembership = selectedRosterMembership(game)
    const selectedClub = game?.club && selectedClubs.get(game.club.eaId)
    const jointGame = joint.get(row.externalId ?? "")?.views.game
    const displayedJointClub = jointGame?.playingClub as import("../lib/jointTransferContexts").BoundClub | undefined
    const league = game?.club ? (selectedClub ? selectedClub.league : null) : game?.gameFreeAgent || jointGame && jointGame.clubState !== "CLUB"
      ? null : jointGame ? jointGame.playingClub && "league" in jointGame.playingClub ? (jointGame.playingClub as import("../lib/jointTransferContexts").BoundClub).league : null : row.club?.league
    const wage = manualWage(row.id, manual.get(row.id)) ?? researchWage(row.id, research.get(row.id)) ?? readGenericGameWage(row)
    const gameSalaryZero = zeroGameSalary({ transferContexts: joint.get(row.externalId ?? "")?.views,
      clubContexts: native.get(row.externalId ?? ""), gameRosterMembership }, "GAME")
    const market = readEconomicMarketValue(row)
    const nationality = profileNationalityPresentation({ id: row.id, eaId: row.externalId, dateOfBirth: row.dateOfBirth?.toISOString() }, 'GAME')
    return [{
      ...(includeStatistics?{realStatistics:statistics.get(row.id)??[]}:{}),
      id: row.id, slug: row.slug, name: game?.gameName ?? row.name, position: game?.position ?? row.position,
      individualAttributes: (game?.position ?? row.position) === "GOL" ? undefined :
        game?.gameAttributesAuthoritative ? game.attributes :
        { ...Object.fromEntries(Object.entries(row.attributes ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === "number")), ...game?.attributes },
      fcIq: readFcIq(row, 'GAME'),
      playStyleAvailability: readPlayStyleAvailability(row, 'GAME'),
      ...(native.has(row.externalId ?? "") ? { clubContexts: native.get(row.externalId!) } : {}),
      ...(wage ? { wage } : {}),
      ...(gameRosterMembership ? { gameRosterMembership } : {}),
      ...(gameSalaryZero ? { gameSalaryZero: true } : {}),
      ...(fc27PublicationReady(FC27_POLICY) ? { careerEconomicCells: projectFC27PublicEconomics("GAME", fc27.get(row.id), manual.get(row.id), research.get(row.id), wage, row.id, locale, false,
        zeroGameFreeAgentEconomics({ transferContexts: joint.get(row.externalId ?? "")?.views, clubContexts: native.get(row.externalId ?? ""), gameRosterMembership }, "GAME")).cells } : {}),
      club: row.club?.name ?? null,
      clubSlug: game?.club ? selectedClub?.slug ?? null : game?.gameFreeAgent ? null
        : jointGame ? jointGame.clubState === "CLUB" && jointGame.playingClub && "slug" in jointGame.playingClub
          ? (jointGame.playingClub as import("../lib/jointTransferContexts").BoundClub).slug : null
          : row.club?.slug ?? null,
      age: calculateAge(game?.gameBirthDate ? new Date(game.gameBirthDate) : row.dateOfBirth),
      ...(joint.get(row.externalId ?? "")?.views.game ? { transferContexts: joint.get(row.externalId ?? "")!.views, transferContext: "GAME" as const,
        club: joint.get(row.externalId ?? "")!.views.game!.clubLabel, clubAsset: null } : {}),
      nationality: gameNationalityLabel(game?.gameNationality, game?.gameNationalityEaId, selectedEaCatalog()?.edition) ?? row.nationality,
      confirmedAdditionalNationalities: nationality.codes, additionalNationalitySources: nationality.sources,
      clubAsset: displayedJointClub ? assets.clubs.get(displayedJointClub.id) ?? null
        : !jointGame && row.club?.id ? assets.clubs.get(row.club.id) ?? null : null,
      secondaryPosition: game?.position ? game.positions[0] ?? null : row.secondaryPosition,
      secondaryPositions: game?.position ? game.positions : row.secondaryPositions,
      image: row.imageUrl ?? officialGamePortrait(row.externalId??undefined,row.dateOfBirth?.toISOString().slice(0,10))?.src ?? undefined, baseOverall: game?.overall ?? row.officialOverall,
      dynamicOverall: row.dynamicOverall, ...readFutscoutPotential(row),
      ...market,
      clubShirtNumber: selectedClubShirt(game?.club, game?.club?.eaId),
      league: league?.name ?? null, leagueSlug: league?.slug ?? null, leagueAsset: league?.id ? assets.leagues?.get(league.id) ?? null : null,
      gameMarketReference: publishedGameMarketReference(game, market.marketValueReadState, locale),
      form: row.form, valueTrend: null,
      ...(game ? {
        eaAvailability: selectedAvailability(game),
        potential: game.potential ?? readFutscoutPotential(row).potential,
        attributes: game.position === 'GOL' ? null : game.gameAttributesAuthoritative ? {
          pace: game.attributes.pace ?? null, shooting: game.attributes.shooting ?? null, passing: game.attributes.passing ?? null,
          dribbling: game.attributes.dribbling ?? null, defending: game.attributes.defending ?? null, physical: game.attributes.physical ?? null,
        } : row.attributes ? { ...row.attributes, ...game.attributes } : row.attributes,
        goalkeeperAttributes: selectedKeeper(game) ?? (game.gameAttributesAuthoritative ? null : row.goalkeeperAttributes),
        playStyles: selectedGameStyles(game) ?? (game.playStyles === 'UNCHANGED' ? mapPlayStyles(row.playStyles ?? []) : []),
        ...(game.club ? { club: selectedClub ? selectedClub.name : game.club.name,
          clubAsset: selectedClub?.id ? assets.clubs.get(selectedClub.id) ?? officialGameClubAsset({ id: selectedClub.id, eaId: selectedClub.externalId, imageUrl: selectedClub.imageUrl }) : null,
          clubImageUrl: selectedClub?.imageUrl ?? null } : game.gameFreeAgent ? { club: null, clubAsset: null } : {})
      } : { attributes: row.attributes, goalkeeperAttributes: row.goalkeeperAttributes, playStyles: mapPlayStyles(row.playStyles ?? []) }),
    }]
  })
}

export async function getComparisonPlayers(slugs: string[], locale: "pt" | "en", context: ComparisonContext): Promise<SelectedPlayer[]> {
  return getContextualSelectedPlayers(slugs, 2, locale, context, context === "REAL")
}

export async function getContextualSelectedPlayers(slugs: string[], limit: 2 | typeof FAVORITES_LIMIT, locale: "pt" | "en", context: ComparisonContext, includeStatistics = false): Promise<SelectedPlayer[]> {
  return projectPublicRead('players:selected', [slugs,limit,locale,context,includeStatistics], () => uncachedGetContextualSelectedPlayers(slugs,limit,locale,context,includeStatistics))
}

async function uncachedGetContextualSelectedPlayers(slugs: string[], limit: 2 | typeof FAVORITES_LIMIT, locale: "pt" | "en", context: ComparisonContext, includeStatistics = false): Promise<SelectedPlayer[]> {
  const normalized=normalizePlayerSlugs(slugs,limit)
  return selectedReads(JSON.stringify([normalized,limit,locale,context,includeStatistics]),()=>readContextualSelectedPlayers(normalized,limit,locale,context,includeStatistics))
}

async function readContextualSelectedPlayers(slugs: string[], limit: 2 | typeof FAVORITES_LIMIT, locale: "pt" | "en", context: ComparisonContext, includeStatistics: boolean): Promise<SelectedPlayer[]> {
  if(context==='GAME')return readCatalogueQuery(()=>readSelectedPlayers(slugs,limit,locale))
  // Both contexts share the authoritative identity read. Their independent
  // projections can run together; neither has to wait for the other's economics.
  const [game,{players},additional]=await readCatalogueQuery(async()=>{
    const selected=await readSelectedPlayerRows(slugs,limit,includeStatistics)
    if(!selected.length)return [[],{players:[]},new Map<string,ReturnType<typeof profileNationalityPresentation>>()] as const
    const {getPlayers}=await import('./playerService')
    return Promise.all([
      projectSelectedPlayers(selected,slugs,locale,includeStatistics),
      getPlayers({membershipContext:'REAL',pageSize:selected.length},{publicSearch:true,locale,playerIds:selected.map(row=>row.id)}),
      Promise.resolve(new Map(selected.map(row => [row.id, profileNationalityPresentation({ id: row.id, eaId: row.externalId, dateOfBirth: row.dateOfBirth?.toISOString() }, 'REAL')]))),
    ])
  })
  const rows = new Map(players.map(player => [player.id, player]))
  return game.map(player => {
    const real = rows.get(player.id)
    const career: CareerEconomicCells = { salary: null, contract: null, clause: null, ...real?.careerEconomicCells }
    if (real && !confirmedEconomicFreeAgent(real, "REAL") && real.transferContexts?.real?.clubState !== "RETIRED" &&
      real.clubContexts?.real?.status !== "RETIRED" && player.gameRosterMembership === "CLUB") {
      for (const field of ["salary", "contract", "clause"] as const) {
        if (!career[field]) {
          const cell = player.careerEconomicCells?.[field]
          if (cell) career[field] = realGameEconomicReference(cell, locale)
        }
      }
    }
    return { ...player,
      confirmedAdditionalNationalities: additional.get(player.id)?.codes ?? [], additionalNationalitySources: additional.get(player.id)?.sources ?? {},
      ...(real ? { name: real.name, nationality: real.nationality, age: real.age, image: real.image } : {}),
      transferContext: "REAL", transferContexts: real?.transferContexts, clubContexts: real?.clubContexts,
      club: real?.club?.name ?? null, clubAsset: real?.club?.asset ?? null, clubSlug: real?.club?.slug ?? null,
      clubImageUrl: real?.club?.imageUrl ?? null, clubShirtNumber: real?.clubShirtNumber,
      league: real?.league ?? null, leagueSlug: real?.leagueSlug ?? null, leagueLogoUrl: real?.leagueLogoUrl ?? null, leagueAsset: real?.leagueAsset ?? null,
      marketValue: real?.marketValue ?? null, marketValueReadState: real?.marketValueReadState,
      reviewedRealMarket: real?.reviewedRealMarket,
      gameMarketReference: undefined, wage: undefined, gameSalaryZero: undefined,
      careerEconomicCells: career,
    }
  })
}
