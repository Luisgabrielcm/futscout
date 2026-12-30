import type { PlayerPosition } from "../types/player"
import { styles } from "./playStyleAssets"
import { FC_IQ_CODES, FC_IQ_FILTER_LEVELS, type FcIqFilterLevel } from './fcIq'

export const PLAYER_SORTS = [
  'relevance',
  "overall-desc", "overall-asc", "potential-desc", "potential-asc", "age-asc", "age-desc",
  "pace-desc", "passing-desc", "dribbling-desc", "value-asc",
  "value-desc", "name-asc", "name-desc", "position-asc", "position-desc",
  "nationality-asc", "nationality-desc", "club-asc", "club-desc", "league-asc", "league-desc",
  'wage-asc', 'wage-desc', 'contract-asc', 'contract-desc', 'clause-asc', 'clause-desc',
] as const

export type PlayerSort = (typeof PLAYER_SORTS)[number]
export type CatalogSearchParams = Record<string, string | string[] | undefined>

export const PLAYER_SEARCH_SORTS = [
  'relevance',
  "overall-desc", "overall-asc", "potential-desc", "potential-asc", "value-desc", "value-asc",
  "wage-desc", "wage-asc", "age-desc", "age-asc", "name-desc", "name-asc",
  "position-desc", "position-asc", "nationality-desc", "nationality-asc",
  "club-desc", "club-asc", "league-desc", "league-asc", "contract-desc", "contract-asc",
] as const satisfies readonly PlayerSort[]

export const PLAYER_SEARCH_POSITIONS: readonly PlayerPosition[] = [
  "GOL", "LD", "LE", "ZAG", "VOL", "MC", "MEI", "MD", "ME", "PD", "PE", "SA", "ATA",
]

export const NUMERIC_FILTER_LIMITS = {
  minHeight: [0, 300], maxHeight: [0, 300], minSkillMoves: [1, 5], minWeakFoot: [1, 5],
  minAge: [0, 120],
  maxAge: [0, 120],
  minOverall: [0, 99],
  maxOverall: [0, 99],
  minPotential: [0, 99],
  maxPotential: [0, 99],
  minValue: [0, Number.MAX_SAFE_INTEGER],
  maxValue: [0, Number.MAX_SAFE_INTEGER],
  minWeeklyWage: [0, Number.MAX_SAFE_INTEGER], maxWeeklyWage: [0, Number.MAX_SAFE_INTEGER],
  minContractYear: [1900, 2200], maxContractYear: [1900, 2200],
  minReleaseClause: [0, Number.MAX_SAFE_INTEGER], maxReleaseClause: [0, Number.MAX_SAFE_INTEGER],
  minPace: [0, 99],
  minShooting: [0, 99],
  minPassing: [0, 99],
  minDribbling: [0, 99],
  minDefending: [0, 99],
  minPhysical: [0, 99],
} as const

type NumericFilter = keyof typeof NUMERIC_FILTER_LIMITS
export type GetPlayersParams = Partial<Record<NumericFilter, number>> & {
  searchKind?: 'name'
  positions?: string
  clubSearch?: string
  leagueSearch?: string
  fcIq?: number
  fcIqLevel?: FcIqFilterLevel
  nationality?: string
  preferredFoot?: "Direito" | "Esquerdo"
  search?: string
  position?: PlayerPosition
  league?: string
  playStyle?: string
  playStyleLevel?: "plus"
  page?: number
  pageSize?: number
  sort?: PlayerSort
  membershipContext?: "GAME" | "REAL"
  economicContext?: 'GAME' | 'REAL'
  currentClub?: string
  parentClub?: string
  clubState?: "CLUB" | "FREE_AGENT" | "LOAN" | "UNKNOWN" | "NOT_IN_SQUAD" | "RETIRED" | "DECEASED" | "PROFESSIONAL_CAREER_INACTIVE"
  nationalTeam?: string
}

type CatalogInput = Partial<Record<keyof GetPlayersParams, unknown>>

// Repeated parameters consistently use the first value, never array coercion.
function firstValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value
}

function textValue(value: unknown): string | undefined {
  const first = firstValue(value)
  return typeof first === "string" ? first.trim().slice(0, 200) || undefined : undefined
}

function integerValue(value: unknown, min: number, max: number): number | undefined {
  const first = firstValue(value)
  if (typeof first !== "number" && typeof first !== "string") return undefined
  if (typeof first === "string" && !first.trim()) return undefined
  const number = Number(first)
  return Number.isSafeInteger(number) && number >= min && number <= max
    ? number : undefined
}

// Used at BOTH the URL boundary and the service boundary before Date/BigInt/Prisma.
// Invalid filters are ignored; invalid navigation falls back to page 1 / size 24.
export function parsePlayerCatalogParams(input: CatalogInput = {}) {
  const numeric: Partial<Record<NumericFilter, number>> = {}
  for (const key of Object.keys(NUMERIC_FILTER_LIMITS) as NumericFilter[]) {
    const [min, max] = NUMERIC_FILTER_LIMITS[key]
    const value = integerValue(input[key], min, max)
    if (value !== undefined) numeric[key] = value
  }
  const position = textValue(input.position)
  const sort = textValue(input.sort)
  const fcIqLevel = FC_IQ_FILTER_LEVELS.find(level => level === textValue(input.fcIqLevel))
  const roleCode = integerValue(input.fcIq, 1, Number.MAX_SAFE_INTEGER)
  const real = textValue(input.membershipContext) === 'REAL' || textValue(input.economicContext) === 'REAL'
  const fcIq = roleCode !== undefined && FC_IQ_CODES[roleCode] && (!real || fcIqLevel) ? roleCode : undefined
  return {
    ...numeric,
    fcIq,
    fcIqLevel: fcIq === undefined ? undefined : fcIqLevel,
    search: textValue(input.search),
    searchKind: textValue(input.searchKind)==='name'?'name' as const:undefined,
    positions: PLAYER_SEARCH_POSITIONS.some(p=>p===position) ? undefined : [...new Set((textValue(input.positions)??'').split(',').filter(value=>PLAYER_SEARCH_POSITIONS.some(p=>p===value)))].join(',')||undefined,
    clubSearch: textValue(input.clubSearch),
    leagueSearch: textValue(input.leagueSearch),
    nationality: textValue(input.nationality),
    preferredFoot: (["Direito", "Esquerdo"] as const).find(foot => foot === textValue(input.preferredFoot)),
    position: PLAYER_SEARCH_POSITIONS.find((item) => item === position),
    league: textValue(input.league),
    economicContext: textValue(input.economicContext) === 'REAL' ? 'REAL' as const : textValue(input.economicContext) === 'GAME' ? 'GAME' as const : undefined,
    membershipContext: textValue(input.membershipContext) === "REAL" ? "REAL" as const : textValue(input.membershipContext) === "GAME" ? "GAME" as const : undefined,
    currentClub: textValue(input.currentClub), parentClub: textValue(input.parentClub),
    clubState: (textValue(input.membershipContext) === "REAL"
      ? ["CLUB", "FREE_AGENT", "LOAN", "UNKNOWN", "NOT_IN_SQUAD", "RETIRED", "DECEASED", "PROFESSIONAL_CAREER_INACTIVE"] as const
      : ["CLUB", "FREE_AGENT", "LOAN", "UNKNOWN", "NOT_IN_SQUAD"] as const).find(s => s === textValue(input.clubState)),
    nationalTeam: /^\d{1,12}$/.test(textValue(input.nationalTeam) ?? "") ? textValue(input.nationalTeam) : undefined,
    playStyle: styles.find(style => style.key === textValue(input.playStyle))?.key,
    playStyleLevel: styles.some(style => style.key === textValue(input.playStyle)) && textValue(input.playStyleLevel) === "plus" ? "plus" as const : undefined,
    page: integerValue(input.page, 1, 100_000) ?? 1,
    pageSize: integerValue(input.pageSize, 1, 100) ?? 24,
    sort: PLAYER_SORTS.find((item) => item === sort) ?? "overall-desc",
  }
}

// Canonical URLs contain only applied, valid public filters. Page size is internal.
export function playerCatalogQuery(input: CatalogInput = {}): string {
  const values = parsePlayerCatalogParams(input)
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (key === "pageSize" || value === undefined || (key === "page" && value === 1) ||
      (key === "sort" && value === "overall-desc")) continue
    query.set(key, String(value))
  }
  return query.toString()
}

export function removePlayerCatalogFilter(
  applied: CatalogInput,
  key: keyof GetPlayersParams,
): string {
  return playerCatalogQuery({ ...applied, [key]: undefined, page: 1 })
}
