import type { PlayerGoalkeeperAttributes } from "./goalkeeperAttributes"
import type { AssetReference } from "../lib/assetPipeline"

/* ========================================
   POSIÇÕES
======================================== */

export type PlayerPosition =
  | "GOL"
  | "LD"
  | "LE"
  | "ZAG"
  | "VOL"
  | "MC"
  | "MEI"
  | "MD"
  | "ME"
  | "PD"
  | "PE"
  | "SA"
  | "ATA"

/* ========================================
   FORMA
======================================== */

export type PlayerForm =
  | "Péssima"
  | "Ruim"
  | "Normal"
  | "Boa"
  | "Excelente"

/* ========================================
   PLAYSTYLES
======================================== */

export type PlayerPlayStyleLevel =
  | "normal"
  | "plus"

export type PlayerPlayStyle = {
  sourceSnapshot?:import('../lib/playStyleSnapshot').PlayStyleSnapshot
  id: string

  name: string

  level: PlayerPlayStyleLevel
}

/* ========================================
   CLUBE
======================================== */

export type PlayerClub = {
  eaId?: string | null
  id?: string
  slug?: string | null
  name: string

  imageUrl: string | null
  asset?: AssetReference | null
}

/* ========================================
   ATRIBUTOS
======================================== */

export type PlayerAttributes = {
  /* ======================================
     RITMO
  ====================================== */

  pace: {
    overall: number

    acceleration: number

    sprintSpeed: number
  }

  /* ======================================
     FINALIZAÇÃO
  ====================================== */

  shooting: {
    overall: number

    positioning: number

    finishing: number

    shotPower: number

    longShots: number

    volleys: number

    penalties: number
  }

  /* ======================================
     PASSE
  ====================================== */

  passing: {
    overall: number

    vision: number

    crossing: number

    freeKickAccuracy: number

    shortPassing: number

    longPassing: number

    curve: number
  }

  /* ======================================
     DRIBLE
  ====================================== */

  dribbling: {
    overall: number

    agility: number

    balance: number

    reactions: number

    ballControl: number

    dribbling: number

    composure: number
  }

  /* ======================================
     DEFESA
  ====================================== */

  defending: {
    overall: number

    interceptions: number

    headingAccuracy: number

    defensiveAwareness: number

    standingTackle: number

    slidingTackle: number
  }

  /* ======================================
     FÍSICO
  ====================================== */

  physical: {
    overall: number

    jumping: number

    stamina: number

    strength: number

    aggression: number
  }
}

/* ========================================
   PLAYER
======================================== */

export type Player = {
  eaAvailability?: { available: boolean; edition: string; version: string }
  dateOfBirth?: string | null
  clubShirtNumber?: number
  clubShirtRosterVersion?: string
  gameMarketReference?: import("../lib/fc27Economics").EconomicCell
  nativeGameProfile?: import('../lib/nativeFc27Profile.server').NativeFc27Profile | null
  playStyleAvailability?: import('../lib/playStyleAvailability').PlayStyleAvailability
  fcIq?: import('../lib/fcIq').FcIqView
  id: string
  wage?: import("../lib/wagePublication").PublishedWage
  gameSalaryZero?: boolean

  slug: string

  name: string

  /* ======================================
     DADOS PESSOAIS
  ====================================== */

  age: number | null

  nationality: string | null

  preferredFoot:
    | "Direito"
    | "Esquerdo"
    | null

  height: number | null

  image?: string

  /* ======================================
     PERFIL TÉCNICO
  ====================================== */

  skillMoves: number | null

  weakFootAbility: number | null

  /* ======================================
     POSIÇÕES
  ====================================== */

  position: PlayerPosition

  /*
    Campo antigo.

    Mantemos temporariamente para os
    componentes que ainda utilizam apenas
    uma posição secundária.
  */

  secondaryPosition?: PlayerPosition

  /*
    Nova estrutura oficial.

    Pode conter nenhuma, uma ou várias
    posições secundárias.
  */

  secondaryPositions: PlayerPosition[]

  /* ======================================
     CLUBE / LIGA
  ====================================== */

  club: PlayerClub | null
  gameRosterMembership?: 'NG_FA' | 'CLUB'
  clubContexts?: import("../lib/clubContexts").ClubContexts
  transferContexts?: import("../lib/jointTransferContexts").JointTransferViews
  transferContext?: "GAME" | "REAL"
  gamePreliminaryMarket?: { amount: number }
  gameCareerManagerMarket?: import("../lib/careerManagerMarket").CareerManagerMarket
  gameOpenFootballMarket?: import("../lib/openFootballMarket").OpenFootballMarket

  league: string | null
  leagueSlug?: string | null
  leagueId?: string | null
  leagueAsset?: AssetReference | null
  leagueLogoUrl?: string | null

  /* ======================================
     OVERALL
  ====================================== */

  baseOverall: number

  dynamicOverall: number | null

  potential: number | null
  // Service projection; imported Player.potential is retained separately, never a fallback.
  legacyPotential?: number | null
  futscoutPotential?: import("../lib/futscoutPotential/read").FutscoutPotentialRead["futscoutPotential"]
  potentialReadState?: import("../lib/futscoutPotential/read").FutscoutPotentialRead["potentialReadState"]

  /* ======================================
     FORMA
  ====================================== */

  form: PlayerForm | null

  /* ======================================
     VALOR DE MERCADO
  ====================================== */

  marketValue: number | null
  marketCurrency?: string | null
  economicMarketValue?: ReturnType<typeof import("../lib/economicData/read").readEconomicMarketValue>["economicMarketValue"]
  marketValueReadState?: ReturnType<typeof import("../lib/economicData/read").readEconomicMarketValue>["marketValueReadState"]

  valueTrend:
    | "up"
    | "down"
    | "stable"
    | null

  /* ======================================
     PLAYSTYLES
  ====================================== */

  playStyles: PlayerPlayStyle[]

  /* ======================================
     ATRIBUTOS
  ====================================== */

  attributes: PlayerAttributes | null

  goalkeeperAttributes?: PlayerGoalkeeperAttributes | null
  careerEconomicCells?: import('../lib/fc27Economics').CareerEconomicCells
  reviewedRealMarket?: import('../lib/fc27Economics').EconomicCell
}
