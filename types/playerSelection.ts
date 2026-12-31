import type { AssetReference } from "../lib/assetPipeline"

export const COMPARISON_ATTRIBUTES = ["pace", "shooting", "passing", "dribbling", "defending", "physical"] as const
export type ComparisonAttribute = (typeof COMPARISON_ATTRIBUTES)[number]

export type SelectedPlayer = {
  confirmedAdditionalNationalities?: string[]
  additionalNationalitySources?: Record<string, string>
  realStatistics?: import("../lib/publicSeasonStatistics").PublicSeasonStatistic[]
  eaAvailability?: import('./player').Player['eaAvailability']
  playStyleAvailability?: import('../lib/playStyleAvailability').PlayStyleAvailability
  fcIq?: import('../lib/fcIq').FcIqView
  transferContexts?: import("../lib/jointTransferContexts").JointTransferViews
  clubContexts?: import("../lib/clubContexts").ClubContexts
  transferContext?: "GAME" | "REAL"
  id: string; slug: string; name: string; position: string
  wage?: import("../lib/wagePublication").PublishedWage
  gameSalaryZero?: boolean
  gameRosterMembership?: 'NG_FA' | 'CLUB'
  careerEconomicCells?: import("../lib/fc27Economics").CareerEconomicCells
  playStyles?: import("./player").PlayerPlayStyle[]
  goalkeeperAttributes?: import("../types/goalkeeperAttributes").GoalkeeperAttributeValues | null
  club: string | null; clubSlug?: string | null; age: number | null; image?: string
  clubImageUrl?: string | null; nationality?: string | null
  clubShirtNumber?: number
  league?: string | null
  leagueSlug?: string | null
  leagueLogoUrl?: string | null
  leagueAsset?: AssetReference | null
  gameMarketReference?: import("../lib/fc27Economics").EconomicCell
  clubAsset?: AssetReference | null
  secondaryPosition?: string | null; secondaryPositions?: string[]
  baseOverall: number; dynamicOverall: number | null; potential: number | null
  legacyPotential?: number | null
  futscoutPotential?: import("../lib/futscoutPotential/read").FutscoutPotentialRead["futscoutPotential"]
  potentialReadState?: import("../lib/futscoutPotential/read").FutscoutPotentialRead["potentialReadState"]
  marketValue: number | null; form: string | null; valueTrend: null
  marketCurrency?: string | null
  economicMarketValue?: ReturnType<typeof import("../lib/economicData/read").readEconomicMarketValue>["economicMarketValue"]
  marketValueReadState?: ReturnType<typeof import("../lib/economicData/read").readEconomicMarketValue>["marketValueReadState"]
  individualAttributes?: Readonly<Record<string, number | null>>
  reviewedRealMarket?: import("../lib/fc27Economics").EconomicCell
  attributes: Record<ComparisonAttribute, number | null> | null
}
