import type {
  Player,
  PlayerForm,
  PlayerPlayStyle,
  PlayerPosition,
} from "../types/player"
import type { PlayerGoalkeeperAttributes } from "../types/goalkeeperAttributes"
import{readPlayStyleSnapshot}from'../lib/playStyleSnapshot'
import { nativeProfile } from '../lib/nativeFc27Profile.server'
import { selectedEaPlayer } from '../lib/selectedEaCatalog.server'

/* ========================================
   DATABASE PLAYER
======================================== */

export type DatabasePlayer = {
  id: string
  externalId?: string | null
  eaFreeAgentEvidence?: string
  slug: string
  name: string

  dateOfBirth: Date | null
  nationality: string | null

  position: string

  secondaryPosition:
    | string
    | null

  secondaryPositions:
    string[]

  preferredFoot:
    | string
    | null

  height:
    | number
    | null

  skillMoves:
    | number
    | null

  weakFootAbility:
    | number
    | null

  imageUrl:
    | string
    | null

  officialOverall:
    number

  dynamicOverall:
    | number
    | null

  potential:
    | number
    | null

  currentFutscoutPotential?: import("../app/generated/prisma/client").Prisma.PlayerFutscoutPotentialCurrentGetPayload<
    typeof import("../lib/futscoutPotential/read").futscoutPotentialReadSelect
  > | null

  economicCurrents?: import("../app/generated/prisma/client").Prisma.PlayerEconomicCurrentGetPayload<
    typeof import("../lib/economicData/read").economicMarketValueReadSelect
  >[]

  marketValue:
    | bigint
    | null

  marketCurrency:
    | string
    | null

  form:
    | string
    | null

  club: {
    externalId?: string | null
    id?: string
    slug?: string
    name: string

    imageUrl:
      | string
      | null

    league: {
      id?: string
      slug?: string
      name: string
    }
  } | null

  attributes: {
    pace: number
    acceleration: number
    sprintSpeed: number

    shooting: number
    positioning: number
    finishing: number
    shotPower: number
    longShots: number
    volleys: number
    penalties: number

    passing: number
    vision: number
    crossing: number
    freeKickAccuracy: number
    shortPassing: number
    longPassing: number
    curve: number

    dribbling: number
    agility: number
    balance: number
    reactions: number
    ballControl: number
    dribblingStat: number
    composure: number

    defending: number
    interceptions: number
    headingAccuracy: number
    defensiveAwareness: number
    standingTackle: number
    slidingTackle: number

    physical: number
    jumping: number
    stamina: number
    strength: number
    aggression: number
  } | null

  goalkeeperAttributes?: {
    diving: number
    handling: number
    kicking: number
    positioning: number
    reflexes: number
    provider: string
    observedAt: Date
  } | null

  playStyles: {
    id?:string
    playerId?:string
    level: string

    playStyle: {
      code: string
      name: string
    }
  }[]
}

/* ========================================
   POSIÇÕES VÁLIDAS
======================================== */

const validPositions:
  PlayerPosition[] = [
    "GOL",
    "LD",
    "LE",
    "ZAG",
    "VOL",
    "MC",
    "MEI",
    "MD",
    "ME",
    "PD",
    "PE",
    "SA",
    "ATA",
  ]

/* ========================================
   IDADE
======================================== */

export function calculateAge(
  dateOfBirth:
    | Date
    | null
): number | null {
  if (!dateOfBirth) {
    return null
  }

  const today =
    new Date()

  let age =
    today.getFullYear() -
    dateOfBirth.getFullYear()

  const monthDifference =
    today.getMonth() -
    dateOfBirth.getMonth()

  if (
    monthDifference < 0 ||
    (
      monthDifference === 0 &&
      today.getDate() <
        dateOfBirth.getDate()
    )
  ) {
    age--
  }

  return age
}

/* ========================================
   POSIÇÃO PRINCIPAL
======================================== */

function mapPosition(
  position: string
): PlayerPosition {
  if (
    validPositions.includes(
      position as PlayerPosition
    )
  ) {
    return position as PlayerPosition
  }

  throw new Error(
    `Posição inválida encontrada no banco: ${position}`
  )
}

/* ========================================
   POSIÇÃO SECUNDÁRIA LEGADA
======================================== */

function mapOptionalPosition(
  position:
    | string
    | null
): PlayerPosition | undefined {
  if (!position) {
    return undefined
  }

  if (
    validPositions.includes(
      position as PlayerPosition
    )
  ) {
    return position as PlayerPosition
  }

  return undefined
}

/* ========================================
   POSIÇÕES SECUNDÁRIAS
======================================== */

function mapSecondaryPositions(
  positions: string[]
): PlayerPosition[] {
  return positions
    .filter(
      (
        position
      ) =>
        validPositions.includes(
          position as PlayerPosition
        )
    )
    .map(
      (
        position
      ) =>
        position as PlayerPosition
    )
}

/* ========================================
   PÉ PREFERIDO
======================================== */

function mapPreferredFoot(
  preferredFoot:
    | string
    | null
):
  | "Direito"
  | "Esquerdo"
  | null {
  if (
    preferredFoot ===
    "Direito"
  ) {
    return "Direito"
  }

  if (
    preferredFoot ===
    "Esquerdo"
  ) {
    return "Esquerdo"
  }

  return null
}

/* ========================================
   FORMA
======================================== */

function mapForm(
  form:
    | string
    | null
): PlayerForm | null {
  if (!form) {
    return null
  }

  const validForms:
    PlayerForm[] = [
      "Péssima",
      "Ruim",
      "Normal",
      "Boa",
      "Excelente",
    ]

  if (
    validForms.includes(
      form as PlayerForm
    )
  ) {
    return form as PlayerForm
  }

  return null
}

/* ========================================
   PLAYSTYLES
======================================== */

export function mapPlayStyles(
  playStyles:
    DatabasePlayer["playStyles"]
): PlayerPlayStyle[] {
  return playStyles.map(
    (
      playerPlayStyle
    ) => ({
      id:
        playerPlayStyle
          .playStyle.code,

      name:
        playerPlayStyle
          .playStyle.name,

      ...(playerPlayStyle.id&&playerPlayStyle.playerId&&readPlayStyleSnapshot({id:playerPlayStyle.id,playerId:playerPlayStyle.playerId,code:playerPlayStyle.playStyle.code,level:playerPlayStyle.level})?{sourceSnapshot:readPlayStyleSnapshot({id:playerPlayStyle.id,playerId:playerPlayStyle.playerId,code:playerPlayStyle.playStyle.code,level:playerPlayStyle.level})!}:{}),
      level:
        playerPlayStyle
          .level === "plus"
          ? "plus"
          : "normal",
    })
  )
}

/* ========================================
   DATABASE → PLAYER
======================================== */

export type PlayerProfile =
  | { status: "ready"; player: Player }
  | { status: "incomplete"; id: string; name: string; eaAvailability?: Player["eaAvailability"] }

function mapGoalkeeperAttributes(
  attributes: DatabasePlayer["goalkeeperAttributes"],
): PlayerGoalkeeperAttributes | null {
  if (!attributes) return null
  return {
    diving: attributes.diving,
    handling: attributes.handling,
    kicking: attributes.kicking,
    positioning: attributes.positioning,
    reflexes: attributes.reflexes,
    provider: attributes.provider,
    observedAt: attributes.observedAt.toISOString(),
  }
}

// Outfield requires its groups; GK may use only its dedicated native statistics.
export function mapDatabasePlayerProfile(databasePlayer: DatabasePlayer): PlayerProfile {
  if (!databasePlayer.attributes && !(databasePlayer.position === 'GOL' && databasePlayer.goalkeeperAttributes)) {
    return { status: "incomplete", id: databasePlayer.id, name: databasePlayer.name }
  }
  return { status: "ready", player: mapDatabasePlayer(databasePlayer) }
}

export function mapDatabasePlayer(
  databasePlayer:
    DatabasePlayer,
  context: "GAME" | "REAL" = "GAME",
): Player {
  // OVR EA is an EA metric in either context; ownership is checked by ID and birth.
  const ea = selectedEaPlayer(databasePlayer)
  const attributes =
    databasePlayer.attributes

  if (!attributes && !(databasePlayer.position === 'GOL' && databasePlayer.goalkeeperAttributes)) {
    throw new Error(
      `Jogador ${databasePlayer.name} não possui atributos cadastrados`
    )
  }

  return {
    id:
      databasePlayer.id,
    dateOfBirth: databasePlayer.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    nativeGameProfile: context === "GAME" ? nativeProfile(databasePlayer.externalId, databasePlayer) : null,
    leagueId: databasePlayer.club?.league.id ?? null,
    ...(databasePlayer.eaFreeAgentEvidence==='CONFIRMED'?{gameRosterMembership:'NG_FA' as const}:{}),

    slug:
      databasePlayer.slug,

    name:
      databasePlayer.name,

    /* ======================================
       DADOS PESSOAIS
    ====================================== */

    age:
      calculateAge(
        databasePlayer.dateOfBirth
      ),

    nationality:
      databasePlayer.nationality,

    preferredFoot:
      mapPreferredFoot(
        databasePlayer.preferredFoot
      ),

    height:
      databasePlayer.height,

    image:
      databasePlayer.imageUrl ??
      undefined,

    /* ======================================
       PERFIL TÉCNICO
    ====================================== */

    skillMoves:
      databasePlayer.skillMoves,

    weakFootAbility:
      databasePlayer
        .weakFootAbility,

    /* ======================================
       POSIÇÕES
    ====================================== */

    position:
      mapPosition(
        databasePlayer.position
      ),

    secondaryPosition:
      mapOptionalPosition(
        databasePlayer
          .secondaryPosition
      ),

    secondaryPositions:
      mapSecondaryPositions(
        databasePlayer
          .secondaryPositions
      ),

    /* ======================================
       CLUBE / LIGA
    ====================================== */

    club:
      databasePlayer.club
        ? {
            id: databasePlayer.club.id,
            eaId: databasePlayer.club.externalId ?? null,
            slug: databasePlayer.club.slug ?? null,
            name:
              databasePlayer
                .club.name,

            imageUrl:
              databasePlayer
                .club.imageUrl,
          }
        : null,

    leagueSlug: databasePlayer.club?.league.slug ?? null,
    league:
      databasePlayer
        .club?.league.name ??
      null,

    /* ======================================
       OVERALL
    ====================================== */

    baseOverall:
      ea?.overall ?? databasePlayer.officialOverall,

    dynamicOverall:
      databasePlayer
        .dynamicOverall,

    potential:
      databasePlayer.potential,

    /* ======================================
       FORMA
    ====================================== */

    form:
      mapForm(
        databasePlayer.form
      ),

    /* ======================================
       MERCADO
    ====================================== */

    marketValue:
      databasePlayer
        .marketValue !== null
        ? Number(
            databasePlayer
              .marketValue
          )
        : null,

    valueTrend: null,

    /* ======================================
       PLAYSTYLES
    ====================================== */

    playStyles:
      mapPlayStyles(
        databasePlayer.playStyles
      ),

    /* ======================================
       ATRIBUTOS
    ====================================== */

    attributes: attributes ? {
      pace: {
        overall:
          attributes.pace,

        acceleration:
          attributes.acceleration,

        sprintSpeed:
          attributes.sprintSpeed,
      },

      shooting: {
        overall:
          attributes.shooting,

        positioning:
          attributes.positioning,

        finishing:
          attributes.finishing,

        shotPower:
          attributes.shotPower,

        longShots:
          attributes.longShots,

        volleys:
          attributes.volleys,

        penalties:
          attributes.penalties,
      },

      passing: {
        overall:
          attributes.passing,

        vision:
          attributes.vision,

        crossing:
          attributes.crossing,

        freeKickAccuracy:
          attributes
            .freeKickAccuracy,

        shortPassing:
          attributes.shortPassing,

        longPassing:
          attributes.longPassing,

        curve:
          attributes.curve,
      },

      dribbling: {
        overall:
          attributes.dribbling,

        agility:
          attributes.agility,

        balance:
          attributes.balance,

        reactions:
          attributes.reactions,

        ballControl:
          attributes.ballControl,

        dribbling:
          attributes.dribblingStat,

        composure:
          attributes.composure,
      },

      defending: {
        overall:
          attributes.defending,

        interceptions:
          attributes.interceptions,

        headingAccuracy:
          attributes.headingAccuracy,

        defensiveAwareness:
          attributes
            .defensiveAwareness,

        standingTackle:
          attributes.standingTackle,

        slidingTackle:
          attributes.slidingTackle,
      },

      physical: {
        overall:
          attributes.physical,

        jumping:
          attributes.jumping,

        stamina:
          attributes.stamina,

        strength:
          attributes.strength,

        aggression:
          attributes.aggression,
      },
    } : null,

    goalkeeperAttributes:
      mapGoalkeeperAttributes(databasePlayer.goalkeeperAttributes),
  }
}
