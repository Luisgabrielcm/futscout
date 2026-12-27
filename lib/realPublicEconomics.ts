import { projectFC27PublicEconomics } from './fc27PublicProjection'
import { fillRealEconomicGaps, reviewedRealClauseCell, reviewedRealSalaryCell, type ReviewedRealClub } from './realEconomicGaps'
import { canUseGameEconomics, realGameEconomicFallback, realGameEconomicReference } from './realEconomicGameFallback'
import { publicEconomicOverlay } from './publicEconomicOverlay'
import { researchFixedSalary } from './researchEconomic'
import { wagePresentation } from './wagePublication'
import type { CareerEconomicCells } from './fc27Economics'
import type { CatalogEconomics } from './fc27CatalogEconomics'

/** Parse only explicit EUR cells. Never interpret GBP/USD or unknown composition as EUR. */
export function economicCellEur(value: string | undefined, locale: 'pt' | 'en'): number | null {
  const match = /^(?:€|EUR)\s*([\d.,]+)(?:\s*\/(?:week|semana))?$/.exec(value?.trim() ?? '')
  if (!match) return null
  const amount = Number(locale === 'pt' ? match[1].replaceAll('.', '').replace(',', '.') : match[1].replaceAll(',', ''))
  return Number.isFinite(amount) && amount >= 0 ? amount : null
}

/** One field-by-field Real policy for profiles, cards, filters and comparisons. */
export function realPublicEconomics(input: {
  id: string; locale: 'pt' | 'en';
  manual: Parameters<typeof projectFC27PublicEconomics>[2];
  research: Parameters<typeof projectFC27PublicEconomics>[3];
  wage: Parameters<typeof projectFC27PublicEconomics>[4];
  game?: Parameters<typeof projectFC27PublicEconomics>[1];
  gameFallback?: Parameters<typeof realGameEconomicFallback>[1];
  selected?: Parameters<typeof realGameEconomicFallback>[0];
  references: CareerEconomicCells; reviewed?: ReviewedRealClub | null;
  confirmedRealClub?: string | null; retired?: boolean; freeAgent?: boolean;
}): CatalogEconomics & { needsGameFallback?: boolean; salaryEstimated: boolean } {
  const { id, locale, manual, research, wage, game, references, reviewed, confirmedRealClub, retired, freeAgent } = input
  if (freeAgent || retired) return { ...projectFC27PublicEconomics('REAL', undefined, manual, research, wage, id, locale, retired, false, freeAgent), salaryEstimated: false }
  const existing = projectFC27PublicEconomics('REAL', undefined, manual, research, wage, id, locale).cells
  const fixed = !manual?.salary && !wage ? researchFixedSalary(research, locale) : undefined
  if (!existing.salary && fixed) existing.salary = { value: fixed.value, source: fixed.detail, sourceUrl: fixed.sourceUrl }
  const overlay = publicEconomicOverlay(manual, research)
  const protectedFields = { salary: !!manual?.salary || !!wagePresentation(wage, id, locale) || !!fixed,
    contract: !!manual?.contract || !!overlay.contract, clause: !!overlay.clause && overlay.clause.status !== 'UNKNOWN' }
  const trusted = fillRealEconomicGaps(existing, {
    salary: reviewedRealSalaryCell(reviewed ?? null, confirmedRealClub, locale),
    clause: reviewedRealClauseCell(reviewed ?? null, confirmedRealClub, locale),
    contract: references.contract?.sourceUrl ? references.contract : null,
  }, protectedFields)
  const live = realGameEconomicFallback(input.selected ?? null, input.gameFallback ?? game, locale)
  const historical = projectFC27PublicEconomics('REAL', game, undefined, undefined, undefined, id, locale).cells
  const cells = fillRealEconomicGaps(trusted, {
    salary: live.salary ?? realGameEconomicReference(historical.salary, locale) ?? references.salary,
    contract: live.contract ?? realGameEconomicReference(historical.contract, locale) ?? references.contract,
    clause: live.clause ?? realGameEconomicReference(historical.clause, locale) ?? references.clause,
  }, protectedFields)
  const year = cells.contract?.value.match(/(?:^|\D)((?:19|20|21)\d{2})(?:\D|$)/)?.[1]
  let weeklyEur = economicCellEur(cells.salary?.value, locale)
  if (cells.salary === existing.salary && wagePresentation(wage, id, locale) && wage) weeklyEur = wage.weeklyEur
  if (cells.salary === live.salary && input.selected) {
    const row = input.selected
    const observed = row.careerMoney?.WAGE_WEEKLY
    const raw = observed ? { amount: observed.amount, currency: observed.currency ?? 'EUR' }
      : row.careerScouting?.weeklyWage !== undefined ? { amount: row.careerScouting.weeklyWage, currency: row.careerScouting.currency }
      : row.squadWeeklyWageEur !== undefined ? { amount: row.squadWeeklyWageEur, currency: 'EUR' } : (input.gameFallback ?? game)?.salary
    if (raw?.currency === 'EUR' && Number.isFinite(raw.amount)) weeklyEur = raw.amount
  }
  return { cells, weeklyEur, contractYear: year ? Number(year) : null,
    salaryEstimated: cells.salary === existing.salary && (!!fixed || !!wagePresentation(wage, id, locale) &&
      (wage?.kind === 'ESTIMATE' || !manual?.salary && research?.salary?.classification === 'ESTIMATED')),
    needsGameFallback: !game && !input.gameFallback && canUseGameEconomics(input.selected ?? null) &&
      (['salary', 'contract', 'clause'] as const).some(field => !protectedFields[field] && !cells[field]),
    clauseEur: economicCellEur(cells.clause?.value, locale) }
}
