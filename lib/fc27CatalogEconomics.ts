import type { GetPlayersParams } from './playerCatalogParams'
import type { CareerEconomicCells, CareerEconomicView } from './fc27Economics'
import { careerEconomicCells, preferExistingReal } from './fc27Economics'
import type { ManualEconomic } from '../services/adminEconomic.server'
import { existingRealEconomicCells } from './fc27RealPresentation'
import { validatedWageClassification, type PublishedWage } from './wagePublication'

export const ECONOMIC_FILTER_KEYS = ['minWeeklyWage', 'maxWeeklyWage', 'minContractYear', 'maxContractYear', 'minReleaseClause', 'maxReleaseClause'] as const
export const economicSort = (sort?: string) => /^(wage|contract|clause)-(asc|desc)$/.test(sort ?? '')
export function hasEconomicFilters(p: GetPlayersParams) { return p.economicContext === 'REAL' || economicSort(p.sort) || ECONOMIC_FILTER_KEYS.some(key => p[key] !== undefined) }
export function effectiveEconomicParams<T extends GetPlayersParams>(input: T, enabled: boolean): T {
  if (enabled) return input
  const result = { ...input }
  for (const key of ECONOMIC_FILTER_KEYS) delete result[key]
  delete result.economicContext
  if (economicSort(result.sort)) result.sort = 'overall-desc'
  return result
}
export type CatalogEconomics = { weeklyEur: number | null; contractYear: number | null; clauseEur: number | null; cells: CareerEconomicCells }
// Same field-by-field precedence as the profile. A known non-EUR clause or YES
// without an amount is not replaced with the game's EUR amount for sorting.
export function catalogEconomics(context: 'GAME' | 'REAL', game: CareerEconomicView | undefined,
  manual: ManualEconomic | undefined, wage: PublishedWage | undefined, id: string, locale: 'pt' | 'en' = 'pt'): CatalogEconomics {
  let cells: CareerEconomicCells | undefined
  const presentation = () => {
    if (cells) return cells
    const fallback = careerEconomicCells(game, locale, context)
    const real = existingRealEconomicCells(manual, wage, id, locale)
    return cells = context === 'GAME' ? { ...fallback, salary: fallback.salary ?? real.salary } : preferExistingReal(real, fallback)
  }
  const validWage = validatedWageClassification(wage, id)
  if (context === 'GAME') return { weeklyEur: game?.salary?.currency === 'EUR' ? game.salary.amount : validWage && wage ? wage.weeklyEur : null,
    contractYear: game?.contractYear ?? null, clauseEur: game?.clause.currency === 'EUR' ? game.clause.amount : null,
    get cells() { return presentation() } }
  return { weeklyEur: game?.salary?.currency === 'EUR' ? game.salary.amount : validWage && wage ? wage.weeklyEur : null,
    contractYear: manual?.contract?.until ? Number(manual.contract.until.slice(0, 4)) : game?.contractYear ?? null,
    clauseEur: manual?.clause && manual.clause.status !== 'UNKNOWN'
      ? manual.clause.status === 'YES' && manual.clause.currency === 'EUR' && manual.clause.amount ? Number(manual.clause.amount) : null
      : game?.clause.currency === 'EUR' ? game.clause.amount : null,
    get cells() { return presentation() } }
}
export function matchesCatalogEconomics(value: CatalogEconomics | undefined, p: GetPlayersParams) {
  for (const [field, min, max] of [['weeklyEur', 'minWeeklyWage', 'maxWeeklyWage'],
    ['contractYear', 'minContractYear', 'maxContractYear'], ['clauseEur', 'minReleaseClause', 'maxReleaseClause']] as const) {
    if (p[min] === undefined && p[max] === undefined) continue
    const n = value?.[field]
    if (n === null || n === undefined || !Number.isFinite(n) || p[min] !== undefined && n < p[min]! || p[max] !== undefined && n > p[max]!) return false
  }
  return true
}
export function compareCatalogEconomics(a: CatalogEconomics | undefined, b: CatalogEconomics | undefined, sort: string) {
  const key = sort.startsWith('wage-') ? 'weeklyEur' : sort.startsWith('contract-') ? 'contractYear' : 'clauseEur'
  const x = a?.[key] ?? null, y = b?.[key] ?? null
  if (x === null) return y === null ? 0 : 1
  if (y === null) return -1
  return sort.endsWith('-asc') ? x - y : y - x
}
