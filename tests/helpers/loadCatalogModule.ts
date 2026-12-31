import * as realPublicEconomics from '../../lib/realPublicEconomics'
import * as comparisonFlow from '../../lib/comparisonFlow'
import * as catalogViewSettings from '../../lib/catalogViewSettings'
import * as accountBrowserBridge from '../../lib/accounts/browserBridge'
import * as internalNavigation from '../../lib/internalNavigation'
import * as matchPresentation from '../../lib/matchPresentation'
import * as competitionVisualBindings from '../../lib/competitionVisualBindings'
import * as stadiumMaps from '../../lib/stadiumMaps'
import * as playerCardEconomics from '../../lib/playerCardEconomics'
import * as clubHistoricalCompetition from '../../lib/clubHistoricalCompetition'
import * as clubCompetitionVisualIdentity from '../../lib/clubCompetitionVisualIdentity'
import * as publicSeasonStatistics from "../../lib/publicSeasonStatistics"
import * as clubRealAvailability from "../../lib/clubRealAvailability"
import * as nativeGameTournamentSlug from "../../lib/nativeGameTournamentSlug"
import * as nativeClubAbsence from '../../lib/nativeClubAbsence1199'
import * as accelerate1199 from '../../lib/accelerate1199'
import * as gameLeagueAlternatives from '../../lib/gameLeagueAlternatives'
import * as bodyTypes1199 from '../../lib/bodyTypes1199'
import * as realCompetitionSeason from '../../lib/realCompetitionSeason'
import * as ownerEconomicCompletion from '../../lib/economicData/ownerEconomicCompletion'
import * as realEconomicGaps from '../../lib/realEconomicGaps'
import * as fc27PriorityPolicy from '../../lib/fc27PriorityPolicy'
import * as eaGameTeamAssignments from "../../lib/eaGameTeamAssignments"
import * as fcIqLanguage from "../../lib/i18n/fcIq"
import * as similarGamePlayers from "../../lib/similarGamePlayers"
import * as profileRating from "../../lib/profileRating"
import * as liveFootballNotice from '../../lib/economicData/liveFootballNotice'
import { readFileSync } from "node:fs"
import { resolve, join, sep } from "node:path"
import { createCatalogModuleCompiler } from "./catalogModuleCompilation"
import * as clubContextReadGate from "../../lib/clubContextReadGate"
import * as jointTransferContexts from "../../lib/jointTransferContexts"
import * as realGameProjection from "../../lib/realGameProjection"
import * as transferReadScope from "../../lib/transferReadScope"
import * as clubContextPreviewPolicy from "../../lib/clubContextPreviewPolicy"
import * as jsxRuntime from "react/jsx-runtime"
import * as i18n from "../../lib/i18n"
import * as i18nConfig from "../../lib/i18n/config"
import * as i18nMetadata from "../../lib/i18n/metadata"
import * as i18nPresentation from "../../lib/i18n/presentation"
import * as i18nServer from "../../lib/i18n/server"
import * as i18nBrowser from "../../lib/i18n/browser"
import * as clubExperience from "../../lib/i18n/clubExperience"
import * as homeI18n from '../../lib/i18n/home'
import * as homeDiscovery from '../../lib/homeDiscovery'
import * as gameConfederationText from "../../lib/i18n/gameConfederations"
import * as connectedNavigation from "../../lib/connectedNavigation"
import * as nationalityMembership from '../../lib/nationalityMembership'
import * as favoritesNavigation from "../../lib/favoritesNavigation"
import * as favoriteListNavigation from "../../lib/favoriteListNavigation"
import * as scoutWorkspaceModel from "../../lib/scoutWorkspace"
import * as comparisonNavigation from "../../lib/comparisonNavigation"
import * as comparisonAttributes from "../../lib/comparisonAttributes"
import * as clubRating from "../../lib/clubRating"
import * as gamePublicClubDirectory from '../../lib/gamePublicClubDirectory'
import * as fc27ClubGameData from '../../lib/fc27ClubGameData'
import * as squadNativeLineup from '../../lib/squadNativeLineup'
import * as clubRosterGroups from '../../lib/clubRosterGroups'
import * as clubCountryIdentity from '../../lib/clubCountryIdentity'
import * as clubProfileFacts from '../../lib/clubProfileFacts'
import * as clubCampaignMilestones from '../../lib/clubCampaignMilestones'
import * as clubHistoryI18n from '../../lib/i18n/clubHistory'
import * as gameCareerClubDirectory from "../../lib/gameCareerClubDirectory"
import * as eaLeagueDirectory from "../../lib/eaLeagueDirectory"
import * as restOfWorldGame from "../../lib/restOfWorldGame"
import * as catalogParams from "../../lib/playerCatalogParams"
import * as playerCollection from "../../lib/playerCollection"
import * as countries from "../../lib/i18n/countries"
import * as profileText from "../../lib/i18n/playerProfile"
import * as playStyleAssets from "../../lib/playStyleAssets"
import * as clubPitchLayout from "../../lib/clubPitchLayout"
import * as tacticalPitch from '../../lib/tacticalPitch'
import * as clubStandingZones from "../../lib/clubStandingZones"
import * as playerProfilePositions from "../../lib/playerProfilePositions"
import * as visualRevision from "../../lib/i18n/visualRevision"
import * as playerHistory from "../../lib/i18n/playerHistory"
import * as playerExperience from "../../lib/i18n/playerExperience"
import * as realStatisticComparison from "../../lib/realStatisticComparison"
import * as realStatisticCache from "../../lib/realStatisticCache"
import * as realStatisticDigest from "../../lib/realStatisticDigest.server"
import * as nodeCrypto from "node:crypto"
import * as realStatistics from "../../lib/realStatistics"
import * as nationalityDirectory from "../../lib/nationalityDirectory"
import * as nationalitySearch from "../../lib/nationalitySearch"
import * as globalSearch from '../../lib/globalSearch'
import * as searchNormalization from '../../lib/searchNormalization'
import * as searchSql from '../../lib/searchSql'
import * as careerPresentation from "../../lib/playerCareerPresentation"
import * as wagePublication from "../../lib/wagePublication"
import * as fc27Economics from '../../lib/fc27Economics'
import * as fc27PublicProjection from '../../lib/fc27PublicProjection'
import * as fc27RealPresentation from '../../lib/fc27RealPresentation'
import * as fc27CatalogEconomics from '../../lib/fc27CatalogEconomics'
import * as wageClassification from "../../lib/wageClassification"
import * as researchEconomic from "../../lib/researchEconomic"
import * as researchContractPresentation from "../../lib/researchContractPresentation"
import * as publicEconomicOverlay from "../../lib/publicEconomicOverlay"
import * as squadCandidatePresentation from "../../lib/squadCandidatePresentation"
import * as squadFcIq from "../../lib/squadFcIq"
import * as moneyPresentation from "../../utils/formatCurrency"
import * as fcIq from '../../lib/fcIq'
import * as playStyleAvailability from '../../lib/playStyleAvailability'
import * as selectedGameStyles from '../../services/selectedGameStyles'
import * as realEconomicReadGate from "../../lib/realEconomicReadGate"
import * as visualAssets from "../../lib/visualAssets"
import * as assetPipeline from "../../lib/assetPipeline"
import * as brandSources from "../../lib/brackBrandSource"
import * as punjabSource from "../../lib/punjabBrandSource"
import * as countryFlags from "../../lib/countryFlags"
import * as React from "react"
import * as squadBuilder from "../../lib/squadBuilder"
import * as playerDiscovery from "../../lib/i18n/playerDiscovery"
import * as recentPlayers from "../../lib/recentPlayers"
import * as growthAnalytics from "../../lib/growthAnalytics"
import * as potentialRead from "../../lib/futscoutPotential/read"
import * as confederations from "../../lib/footballConfederations"
import * as realGameFallback from "../../lib/realEconomicGameFallback"
import * as nativeProfile from '../../lib/nativeFc27Profile'
import * as nativeNationalShirts from '../../lib/nativeNationalShirts1199'
import * as officialGameFlags from '../../lib/officialGameFlags'
import * as nativeNationalityFlag from '../../lib/nativeNationalityFlag'
import * as gamePortraitRecovery from '../../lib/gamePortraitRecovery'
import * as editorialLeaguePreview from '../../lib/officialEditorialLeaguePreview'
import * as recoveredClubCrests from '../../lib/recoveredClubCrests'
import * as nativeProfileServer from '../../lib/nativeFc27Profile.server'
import * as economicRead from "../../lib/economicData/read"
import * as economicCatalog from "../../lib/economicData/catalog"
import * as sharedCatalogueVisuals from "../../lib/sharedCatalogueVisuals"
import * as preliminaryMarket from "../../lib/preliminaryMarket"
import * as openFootballMarket from "../../lib/openFootballMarket"
import * as playerTeamEvidence from "../../lib/playerTeamEvidence"
import * as estimateNotice from "../../lib/economicData/estimateNotice"
import * as potentialCatalog from "../../lib/futscoutPotential/catalog"
import * as officialGameVisuals from "../../lib/officialGameVisuals"
import * as nativeRunStyles from "../../lib/nativeRunStyles1199"
import * as publicPlayerRead from "../../services/publicPlayerRead"
import * as catalogueReadOnly from "../../lib/prismaReadOnly"
import * as catalogueConcurrency from "../../lib/concurrentCatalogueReads"
import * as careerTraits from "../../lib/fc27CareerTraits"
import * as playerSelections from "../../lib/playerSelections"
import * as transferContexts from "../../lib/jointTransferContexts"
import { Prisma } from "../../app/generated/prisma/client"
import { createElement, type ReactNode } from "react"

// Compile TSX in memory using React's automatic runtime, without starting Next.
// Every runtime dependency must be supplied explicitly: no DB/env/network imports.
const compileCatalogModule = createCatalogModuleCompiler()
export function loadCatalogModule<T>(path: string, dependencies: Record<string, unknown>, globals: Record<string, unknown> = {}): T {
  const fileName = resolve(path)
  const script = compileCatalogModule(fileName, readFileSync(fileName, "utf8"))
  const compiledModule = { exports: {} }
  const allowed: Record<string, unknown> = { "react/jsx-runtime": jsxRuntime, ...dependencies }
  const requireFake = (name: string): unknown => {
    if (name.endsWith('/comparisonFlow')) return comparisonFlow
    if (name === './ComparisonFlow.module.css') return Object.fromEntries(
      'picker slots slot filled identity compactIdentity photo smallPhoto club slotActions selectionActions search searchHeading results result resultPhoto pagination tray trayHeading trayPlayers trayActions guidance'.split(' ').map(key => [key, key]))
    if (name === './useComparisonIdentities') return loadCatalogModule('app/components/useComparisonIdentities.ts', { react: React })
    if (['ComparisonPicker', 'ComparisonPlayerIdentity', 'ComparisonResultsBoundary'].includes(name.split('/').at(-1) ?? '')) return loadCatalogModule(`app/components/${name.split('/').at(-1)}.tsx`, {
      react: React, 'next/navigation': { useRouter: () => ({ push: () => {} }) },
    })
    if (name.endsWith('/ComparisonTray')) return loadCatalogModule('app/components/ComparisonTray.tsx', {
      react: React, 'next/navigation': { usePathname: () => '/pt', useSearchParams: () => new URLSearchParams() },
    })
    if (name.endsWith('/tacticalPitch')) return tacticalPitch
    if (name === './TacticalPitch.module.css') return {pitch:'tacticalPitch',markings:'tacticalMarkings',band:'tacticalBand',slot:'tacticalSlot'}
    if (name === './TacticalPitch') return loadCatalogModule('app/components/TacticalPitch.tsx',{})
    if (name === './TacticalPlayerCard') return loadCatalogModule('app/components/TacticalPlayerCard.tsx',{})
    if (name === "./SquadRating") return loadCatalogModule("app/components/SquadRating.tsx", { "./SquadRating.module.css": { badge: "squadRating", label: "ratingLabel", value: "ratingValue" } })
    if (name === "./FavoritesView.module.css") return Object.fromEntries(
      ["toolbar", "selection", "newList", "options", "optionsButton", "menu", "editor", "explanation", "formActions", "form", "empty", "count"].map(key => [key, key]),
    )
    if (name === "./PlayerActions.module.css") return { primaryAction: "primaryAction", actions: "actions", buttons: "buttons" }
    if (name === "./SquadPositionPicker.module.css") return Object.fromEntries(
      ["dialog", "header", "body", "sources", "search", "searchRow", "filters", "more", "checkbox", "applied", "results", "grid", "choice", "profileLink", "pagination", "footer"].map(key => [key, key]),
    )
    if (name.endsWith('/gameLeagueAlternatives')) return gameLeagueAlternatives
    if (name.endsWith('/bodyTypes1199')) return bodyTypes1199
    if (name.endsWith('/accelerate1199')) return accelerate1199
    if (name.endsWith('/nativeFc27Profile.server') && !Object.hasOwn(allowed, name)) return nativeProfileServer
    if (name.endsWith('/nativeFc27Profile')) return nativeProfile
    if (name.endsWith("/footballConfederations") && !Object.hasOwn(allowed, name)) return confederations
    if (name.endsWith("/realEconomicGameFallback") && !Object.hasOwn(allowed, name)) return realGameFallback
    if (name.endsWith('/nativeClubAbsence1199')) return nativeClubAbsence
    if (name.endsWith('/nativeNationalShirts1199')) return nativeNationalShirts
    if (name.endsWith('/officialGameFlags')) return officialGameFlags
    if (name.endsWith('/nativeNationalityFlag')) return nativeNationalityFlag
    if (name.endsWith('/gamePortraitRecovery')) return gamePortraitRecovery
    if (name.endsWith('/officialEditorialLeaguePreview')) return editorialLeaguePreview
    if (name.endsWith('/recoveredClubCrests')) return recoveredClubCrests
    if (name.endsWith("/utils/formatCurrency")) return { ...moneyPresentation, ...allowed[name] as object | undefined }
    if (Object.hasOwn(allowed, name)) return allowed[name]
    if (name.endsWith('/globalSearch')) return globalSearch
    if (name.endsWith('/searchNormalization')) return searchNormalization
    if (name.endsWith('/searchSql')) return searchSql
    if (name.endsWith('/nationalitySearch')) return nationalitySearch
    // Legacy fixtures have no entity registry. Dedicated search tests supply
    // real metadata and verify the versioned reader independently.
    if (name.endsWith('/nationalityMembership') && !Object.hasOwn(allowed,name)) return nationalityMembership
    if (name.endsWith('/searchEntities.server')) return {getSearchEntities:async()=>({clubs:[],leagues:[]})}
    if (name === './GlobalSearchForm' || name === './SmartSearchInput') return loadCatalogModule('app/components/'+name.slice(2)+'.tsx', {
      'next/navigation': {useRouter:()=>({push:()=>{}})},
      'next/link': ({children,...props}:{children:ReactNode})=>createElement('a',props,children),
      './GlobalSearch.module.css': {input:'smartSearchInput',suggestions:'searchSuggestions',option:'searchOption',group:'searchGroup'},
      './ClubBadge':()=>null,
    })
    if(name.endsWith('/i18n/home'))return homeI18n
    if(name.endsWith('/homeDiscovery'))return homeDiscovery
    if(name.endsWith('/HomeDiscovery.module.css'))return {__esModule:true,default:new Proxy({},{get:(_target,key)=>String(key)})}
    if(name.endsWith('/HomeRankings'))return loadCatalogModule('app/components/HomeRankings.tsx',{react:React})
    if(name.endsWith('/gamePublicClubDirectory'))return gamePublicClubDirectory
    if(name.endsWith('/fc27ClubGameData'))return fc27ClubGameData
    if(name.endsWith('/squadNativeLineup'))return squadNativeLineup
    if(name.endsWith('/clubRosterGroups'))return clubRosterGroups
    if(name.endsWith('/clubCountryIdentity'))return clubCountryIdentity
    if(name.endsWith('/clubProfileFacts'))return clubProfileFacts
    if(name.endsWith('/clubCampaignMilestones'))return clubCampaignMilestones
    if(name.endsWith('/i18n/clubHistory'))return clubHistoryI18n
    if(name.endsWith('/ClubDirectory.module.css'))return {directory:'clubDirectory',profile:'clubProfile'}
    if(name==='./ClubStars.module.css')return {stars:'clubStars',icons:'starIcons',star:'star',number:'starNumber'}
    if(name==='./clubCountryRead.server'&&allowed['../lib/prisma'])return loadCatalogModule('services/clubCountryRead.server.ts',{'server-only':{},react:React,'../lib/prisma':allowed['../lib/prisma'],'../app/generated/prisma/client':{Prisma}})
    if (name.endsWith('/playerSearchOptions.server')) {
      const dependency = Object.entries(allowed).find(([path])=>path.endsWith('/playerService'))?.[1] ?? {}
      return loadCatalogModule('services/playerSearchOptions.server.ts', {'server-only':{},'./playerService':dependency})
    }
    if (name.endsWith('/CatalogRevisionObserver')) return loadCatalogModule('app/components/CatalogRevisionObserver.tsx', {
      react:React,'next/navigation':{usePathname:()=>'/pt',useRouter:()=>({refresh:()=>{}})},
    })
    if (name === './CatalogOptionPicker') return loadCatalogModule('app/components/CatalogOptionPicker.tsx', {})
    if (name.endsWith('/favoriteListNavigation')) return favoriteListNavigation
    if (name === './FavoriteListDestination.module.css') return { banner: 'favoriteListDestination' }
    if (name.endsWith('/FavoriteListDestination')) return loadCatalogModule('app/components/FavoriteListDestination.tsx', { react: React })
    if (name === './useHydrationReady') return loadCatalogModule('app/components/useHydrationReady.ts', { react: React })
    if (name === './useDismissiblePlayerMenu') return loadCatalogModule('app/components/useDismissiblePlayerMenu.ts', { react: React })
    if (name === './CatalogOptionPicker.module.css') return Object.fromEntries(['picker','list','option','status'].map(key => [key,key]))
    // Legacy domain fixtures run with the public projection feature disabled.
    // Projection correctness is exercised independently with real cache adapters.
    if (name.endsWith('/publicReadProjection.server')) return {
      projectPublicRead: async (_kind: string, _args: unknown, read: () => Promise<unknown>) => read(),
      publicReadVersion: async () => null,
      publicRootProofScope: () => false,
      publicReadTemporalDeadline: () => undefined,
      markPublicReadUncacheable: () => {},
    }
    if (name.endsWith('/generated/prisma/client')) return { Prisma }
    if (name.endsWith('/prismaReadOnly')) return catalogueReadOnly
    if (name.endsWith('/concurrentCatalogueReads')) return catalogueConcurrency
    if (name.endsWith('/fc27CareerTraits')) return careerTraits
    if (name.endsWith('/playerSelections')) return playerSelections
    if (name.endsWith('/officialGameVisuals')) return officialGameVisuals
    if (name.endsWith('/nativeRunStyles1199')) return nativeRunStyles
    if (name.endsWith('/publicPlayerRead')) return publicPlayerRead
    if (name.endsWith('/selectedEaCatalog.server')) return { selectedEaCatalog: () => null, selectedEaPlayer: () => null, selectedRosterMembership: () => undefined }
    if (name.endsWith('/selectedEaPlayerRead')) return { selectedAvailability: () => undefined, selectedClubBindings: async () => new Map(),
      selectedDatabasePlayer: (player: unknown) => player, selectedKeeper: () => null }
    if (name.endsWith('/EaAvailability')) return loadCatalogModule('app/components/EaAvailability.tsx', {})
    if (name.endsWith('/selectedGameStyles')) return selectedGameStyles
    if (name.endsWith('/playStyleAvailabilityRead.server')) return { readPlayStyleAvailability: () => undefined }
    if (name.endsWith('/fcIqRead.server')) return { readFcIq: () => undefined, fcIqEnabled: () => false, fcIqFilterIds: () => [] }
    if (name === 'next/cache') return { unstable_cache: (fn: unknown) => fn }
    if (name.endsWith('/publicCacheVersion.server')) return { readPublicCacheVersion: async () => null }
    if (name === "react" && !Object.hasOwn(allowed, name)) return { ...React, cache: (fn: unknown) => fn }
    if (name.endsWith("/clubContextReadGate")) return clubContextReadGate
    if (name.endsWith("/jointTransferContexts") && !Object.hasOwn(allowed, name)) return jointTransferContexts
    if (name.endsWith("/realGameProjection") && !Object.hasOwn(allowed, name)) return realGameProjection
    if (name.endsWith("/transferReadScope") && !Object.hasOwn(allowed, name)) return transferReadScope
    if (name.endsWith("/clubContextPreviewPolicy")) return clubContextPreviewPolicy
    // Shared presentation functions run for real. This explicit allowlist has
    // no DB/env loading/network modules; operational dependencies remain fakes.
    if (name.endsWith('/realEconomicGapReferences.server')) return { readRealEconomicGapReference: () => ({ salary: null, contract: null, clause: null }), readReviewedRealClub: () => null }
    if (name.endsWith('/catalogueClubSearch.server')) return loadCatalogModule('lib/catalogueClubSearch.server.ts', {
      'server-only': {}, './data/clubCompetitionIdentities.json': JSON.parse(readFileSync(resolve('lib/data/clubCompetitionIdentities.json'), 'utf8')),
      './sharedCatalogueVisuals': sharedCatalogueVisuals,
    })
    const presentation: Record<string, unknown> = {
      "lib/squadCandidatePresentation": squadCandidatePresentation,
      "lib/squadFcIq": squadFcIq,
      'lib/clubRealAvailability': clubRealAvailability,
      'lib/nativeGameTournamentSlug': nativeGameTournamentSlug,
      'lib/economicData/ownerEconomicCompletion': ownerEconomicCompletion,
      "lib/sharedCatalogueVisuals": sharedCatalogueVisuals,
      "lib/preliminaryMarket": preliminaryMarket,
      "lib/openFootballMarket": openFootballMarket,
      "lib/playerTeamEvidence": playerTeamEvidence,
      'lib/realEconomicGaps': realEconomicGaps,
      'lib/realPublicEconomics': realPublicEconomics, 'lib/playerCardEconomics': playerCardEconomics,
      "lib/i18n": i18n, "lib/i18n/config": i18nConfig,
      "lib/i18n/playerDiscovery": playerDiscovery,
      "lib/recentPlayers": recentPlayers,
      "lib/growthAnalytics": growthAnalytics,
      "lib/i18n/metadata": i18nMetadata, "lib/i18n/presentation": i18nPresentation,
      "lib/i18n/server": i18nServer,
      "lib/i18n/browser": i18nBrowser,
      "lib/i18n/clubExperience": clubExperience,
      "lib/i18n/gameConfederations": gameConfederationText,
      "lib/connectedNavigation": connectedNavigation,
      "lib/nationalityMembership": nationalityMembership,
      "lib/favoritesNavigation": favoritesNavigation,
      "lib/scoutWorkspace": scoutWorkspaceModel,
      "lib/comparisonNavigation": comparisonNavigation,
      "lib/comparisonAttributes": comparisonAttributes,
      "lib/clubRating": clubRating,
      "lib/gameCareerClubDirectory": gameCareerClubDirectory,
      "lib/eaLeagueDirectory": eaLeagueDirectory,
      "lib/restOfWorldGame": restOfWorldGame,
      "lib/playerCatalogParams": catalogParams,
      "lib/i18n/countries": countries,
      "lib/i18n/playerProfile": profileText,
      "lib/playStyleAssets": playStyleAssets,
      "lib/clubPitchLayout": clubPitchLayout,
      "lib/clubStandingZones": clubStandingZones,
      "lib/playerProfilePositions": playerProfilePositions,
      "lib/profileRating": profileRating,
      "lib/eaGameTeamAssignments": eaGameTeamAssignments,
      "lib/i18n/fcIq": fcIqLanguage,
      "lib/similarGamePlayers": similarGamePlayers,
      "lib/i18n/visualRevision": visualRevision,
      "lib/i18n/playerHistory": playerHistory,
      "lib/i18n/playerExperience": playerExperience,
      "lib/realStatistics": realStatistics,
      "lib/nationalityDirectory": nationalityDirectory,
      "lib/nationalitySearch": nationalitySearch,
      "lib/playerCareerPresentation": careerPresentation,
      "lib/wagePublication": wagePublication,
      'lib/fc27Economics': fc27Economics,
      'lib/fcIq': fcIq,
        'lib/playStyleAvailability': playStyleAvailability,
      'lib/fc27PublicProjection': fc27PublicProjection,
      'lib/fc27RealPresentation': fc27RealPresentation,
      'lib/fc27CatalogEconomics': fc27CatalogEconomics,
      "lib/wageClassification": wageClassification,
      "lib/researchEconomic": researchEconomic,
      "lib/researchContractPresentation": researchContractPresentation,
      "lib/publicEconomicOverlay": publicEconomicOverlay,
      "lib/realEconomicReadGate": realEconomicReadGate,
      "./wageClassification": wageClassification,
      "lib/visualAssets": visualAssets,
      "lib/assetPipeline": assetPipeline,
      "lib/brackBrandSource": brandSources,
      "lib/punjabBrandSource": punjabSource,
      "lib/countryFlags": countryFlags,
      "lib/futscoutPotential/read": potentialRead,
      "lib/economicData/read": economicRead,
      "lib/economicData/catalog": economicCatalog,
      "lib/economicData/estimateNotice": estimateNotice,
      "lib/economicData/liveFootballNotice": liveFootballNotice,
      "lib/futscoutPotential/catalog": potentialCatalog,
    }
    if (name.endsWith("/playerCollection")) return playerCollection
    const pureName = name.replace(/^(?:\.\.\/)+/, "")
    if (pureName === "lib/squadBuilder") return squadBuilder
    if (pureName === "lib/fc27PriorityPolicy" && !Object.hasOwn(allowed, name)) return fc27PriorityPolicy

    if (Object.hasOwn(presentation, pureName)) return presentation[pureName]
    if (name.endsWith("/adminEconomic.server") && !Object.hasOwn(allowed, name)) return {
      readManualEconomics: async () => new Map(), manualWage: () => undefined,
    }
    if (name.endsWith("/genericGameWage.server") && !Object.hasOwn(allowed, name)) return { readGenericGameWage: () => undefined }
    if (name.endsWith("/researchEconomicRead.server") && !Object.hasOwn(allowed, name)) return {
      readResearchEconomics: async () => new Map(),
    }
    if (name.endsWith("/fc27EconomicRead.server")) return { readFC27Economics: async () => undefined }
    if (name === "./useScoutWorkspace" && !Object.hasOwn(allowed,name)) return {
      scoutWorkspace: scoutWorkspaceModel.createScoutWorkspace(() => undefined),
      useFavoriteLists: () => [], useSquads: () => [], useScoutWorkspace: () => scoutWorkspaceModel.parseWorkspace(undefined),
    }
    if (name === "./usePlayerSelections") return {
      usePlayerSelections: () => ({ ready: false, slugs: [] }),
      usePlayerMarked: () => ({ ready: false, marked: false }),
    }
    if (["./SavedSearches","./PlayerFavoriteLists","./PlayerListMemberships"].includes(name) && !Object.hasOwn(allowed,name)) return { __esModule:true, default:() => null }
    if (name.endsWith("/PlayerAlternatives")) return { __esModule: true, default: () => null }
    if (name.endsWith("/SimilarGamePlayers")) return { __esModule: true, default: () => null }
    if (['PlayerFcIq','FcIqRoleLinks','FcIqFilter','GameNationalIdentity','PlayStyleIcon','ComparisonRadar'].includes(name.split('/').at(-1) ?? '')) return loadCatalogModule(`app/components/${name.split('/').at(-1)}.tsx`, {})
    // Shared UI runs for real, with a strict finite list, never services.
    const component = name.split("/").at(-1)
    if(name.endsWith('/catalogViewSettings'))return catalogViewSettings
    if(name.endsWith('/accounts/browserBridge')&&!Object.hasOwn(allowed,name))return {...accountBrowserBridge,accountScopedStorage:(context?:'GAME'|'REAL')=>{
      const browser=globals.window as {localStorage?:Storage}|undefined
      return browser?.localStorage??globals.localStorage as Storage|undefined??accountBrowserBridge.accountScopedStorage(context)
    }}
    // These public-render tests run with accounts disabled. Authenticated UI has
    // its own isolated integration tests and must not leak into public snapshots.
    if(['AccountMenu','SaveComparison','AudienceMeasurement'].includes(component??'')&&!Object.hasOwn(allowed,name))return {__esModule:true,default:()=>null}
    if(component==='AccountBoundary'&&!Object.hasOwn(allowed,name))return {__esModule:true,default:({children}:{children:ReactNode})=>children}
    if (name.endsWith('/internalNavigation')) return internalNavigation
    if (name === './internalNavigationStore' && !Object.hasOwn(allowed,name)) return {
      useNavigationView: () => ({value:undefined,save:()=>{}}), useNavigationRevision: () => 0,
      useNavigationDisclosure: () => ({value:undefined,save:()=>false}),
      installInternalNavigation: () => () => {}, afterNavigationRender: () => {}, canReturnInternally: () => false,
    }
    // Reader tests verify the exact metadata supplied by RSC pages. The hosted
    // navigation and its actual History API adapter have separate UI/journey tests.
    if (component === 'PageNavigation' && !Object.hasOwn(allowed,name)) return {
      __esModule:true, default:({children}:{children:ReactNode})=>children,
      PageTrail: ({items,fallbackHref}:{items:{label:string;href?:string}[];fallbackHref?:string}) => createElement('nav',
        {'aria-label':fallbackHref?.startsWith('/en')?'Breadcrumb':'Caminho de navegação','data-return-fallback':fallbackHref},
        items.map((item,i)=>createElement('span',{key:i,'aria-current':i===items.length-1?'page':undefined},item.href&&i<items.length-1?createElement('a',{href:item.href},item.label):item.label))),
    }
    if (component === "PlayerSquads") return loadCatalogModule("app/components/PlayerSquads.tsx", {
      react: React,
      "next/navigation": { usePathname: () => "/pt/jogadores", useSearchParams: () => new URLSearchParams() },
    })
    if (component === "UiButton") return loadCatalogModule("app/components/UiButton.tsx", {})
    if (component === "NavigationDisclosure") return loadCatalogModule("app/components/NavigationDisclosure.tsx", {})
    if (component === "StadiumLink") return loadCatalogModule("app/components/StadiumLink.tsx", {})
    if (component === "CompetitionIdentity") return loadCatalogModule("app/components/CompetitionIdentity.tsx",
      Object.hasOwn(allowed,'./LeagueLogo')?{'./LeagueLogo':allowed['./LeagueLogo']}:{})
    if (name.endsWith('/competitionVisualBindings')) return competitionVisualBindings
    if (name.endsWith('/matchPresentation')) return matchPresentation
    if (name.endsWith('/stadiumMaps')) return stadiumMaps
    if (name.endsWith('/clubStandingZones')) return clubStandingZones
    if (component === "ClubLeagueLabel") return loadCatalogModule("app/components/ClubLeagueLabel.tsx", {})
    if (component === 'ClubStars')return loadCatalogModule('app/components/ClubStars.tsx',{})
    if (component === "PlayerActions") return loadCatalogModule("app/components/PlayerActions.tsx", {})
    if (component === "CatalogViews") return loadCatalogModule("app/components/CatalogViews.tsx", { react: React })
    if (component && ['PlayerCollection', 'PlayerPickerResults'].includes(component)) return loadCatalogModule(`app/components/${component}.tsx`, { ...dependencies, 'server-only': {} })
    if (component === "CatalogPlayerList") return loadCatalogModule("app/components/CatalogPlayerList.tsx", { "server-only": {} })
    if (component === "CatalogPlayerCards") {
      const card = Object.keys(dependencies).find(dependency => dependency.endsWith('/PlayerCard'))
      return loadCatalogModule("app/components/CatalogPlayerCards.tsx", {
        "server-only": {},
        "./PlayerCard": card ? dependencies[card] : loadCatalogModule("app/components/PlayerCard.tsx", {}),
      })
    }
    if (component && ["PlayerDiscovery", "RecentPlayers"].includes(component) && !Object.hasOwn(allowed, name))
      return loadCatalogModule(`app/components/${component}.tsx`, { react: React })
    if (component === "PlayerClubContexts" && !Object.hasOwn(allowed, name))
      return loadCatalogModule("app/components/PlayerClubContexts.tsx", {})
    if (component === "PlayerLoanContext" && !Object.hasOwn(allowed, name))
      return loadCatalogModule("app/components/PlayerLoanContext.tsx", {})
    if (component === "JointTransferFilters" && !Object.hasOwn(allowed, name))
      return loadCatalogModule("app/components/JointTransferFilters.tsx", {})
    if (name.endsWith('/nationalityEvidence.server') && !Object.hasOwn(allowed, name))
      return loadCatalogModule('services/nationalityEvidence.server.ts', { 'server-only': {},
        'node:fs': { readFileSync: () => { throw Object.assign(new Error('Unit fixture has no admitted nationality artifact'), { code: 'ENOENT' }) } },
        '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => null } })
    if (component && ["EconomicSummary", "PlayerTeamDetails", "PlayerNationalityFlags"].includes(component) && !Object.hasOwn(allowed, name))
      return loadCatalogModule(`app/components/${component}.tsx`, {})
    if (!Object.hasOwn(allowed, name) && component === "ProfileAdSlot") {
      const unavailable = () => { throw Error("UNMOCKED_AD_FILE") }
      return loadCatalogModule("app/components/ProfileAdSlot.tsx", { react: React, "server-only": {},
        "node:path": { resolve, join, sep }, "node:fs": { realpathSync: unavailable, statSync: unavailable, readFileSync: unavailable } })
    }
    if (!Object.hasOwn(allowed, name) && component && ["ProfileSectionLinks", "PlayerRealTeams", "PlayerRealHistory", "PlayerGameTeams", "ProfileRatingScale", "CareerEconomicValue", "CareerEconomicFilters", "PlayerPublishedEconomics", "EstimatedValueNote", "IndieMarketSource", "MarketValueInformation", "PlayerRealMarketValue", "PlayerImage", "CountryFlag", "CatalogPagination", "NationalityDirectory", "PlayerCareer", "PlayerHistory", "PlayerCurrentStatistics", "PlayerSeasonStatistics", "PlayerExperienceNav", "LeagueLogo", "ClubLogo", "ClubBadge", "BrandAssetFallback"].includes(component)) {
      return loadCatalogModule(`app/components/${component}.tsx`, { react: React })
    }
    if (name === "next/link" && !Object.hasOwn(allowed, name)) return function TestLink({ children, href, ...props }: { children: ReactNode; href: string; prefetch?: boolean }) {
      const attributes = { ...props }
      delete attributes.prefetch
      return createElement("a", { ...attributes, href }, children)
    }
    if (name === "next/server" && !Object.hasOwn(allowed, name)) return { connection: async () => {} }
    if (name === "./clubMembershipCatalog.server" && allowed["../lib/prisma"]) return loadCatalogModule("services/clubMembershipCatalog.server.ts", {
      "server-only": {},
      "../lib/prisma": allowed["../lib/prisma"],
      "../app/generated/prisma/client": { Prisma },
      "../lib/jointTransferContexts": allowed["../lib/jointTransferContexts"] ?? transferContexts,
      ...(Object.hasOwn(allowed, "./jointTransferRead.server")
        ? { "./jointTransferRead.server": allowed["./jointTransferRead.server"] }
        : {}),
    }, globals)
    if (name === "next/image" && !Object.hasOwn(allowed, name)) return { __esModule: true,
      default: ({ src, ...props }: { src: string; [key: string]: unknown }) => createElement("img", { ...props, src }) }
    if(name.endsWith('/realStatisticComparison'))return realStatisticComparison
    if(name.endsWith('/realStatisticCache'))return realStatisticCache
    if(name.endsWith('/realStatisticDigest.server'))return realStatisticDigest
    if(name==='node:crypto')return nodeCrypto
    if(name==='./realStatisticsRead.server'&&allowed['../lib/prisma'])return loadCatalogModule('services/realStatisticsRead.server.ts',{'server-only':{},react:React,'../lib/prisma':allowed['../lib/prisma']})
    if(component==='RealComparisonStatistics'&&!Object.hasOwn(allowed,name))return loadCatalogModule('app/components/RealComparisonStatistics.tsx',{react:React,'next/navigation':{useRouter:()=>({replace:()=>{}}),useSearchParams:()=>new URLSearchParams()}})
    if (name.endsWith("/publicSeasonStatistics")) return publicSeasonStatistics
    if (name.endsWith("/realCompetitionSeason")) return realCompetitionSeason
    if (name.endsWith("/clubHistoricalCompetition")) return clubHistoricalCompetition
    if (name.endsWith("/clubCompetitionVisualIdentity")) return clubCompetitionVisualIdentity
    if (!Object.hasOwn(allowed, name)) throw new Error("Unmocked dependency: " + name)
    return allowed[name]
  }
  script.runInNewContext({
    structuredClone,
    URL,
    URLSearchParams,
    process: { env: Object.freeze({}) },
    ...globals,
    module: compiledModule, exports: compiledModule.exports, require: requireFake,
  }, { timeout: 5000 })
  return compiledModule.exports as T
}
