import { displaySalary, withoutWeeklyUnit } from './playerCareerPresentation'
import { wagePresentation } from './wagePublication'
import { confirmedEconomicFreeAgent, zeroGameFreeAgentEconomics, zeroGameSalary } from './publicEconomicOverlay'
import { formatCompactCurrency } from '../utils/formatCurrency'
import type { Player } from '../types/player'
import type { VerifiedSalary } from '../types/playerCareer'
import type { Locale } from './i18n'

type Input = Pick<Player, 'id' | 'wage' | 'careerEconomicCells' | 'transferContexts' | 'clubContexts' |
  'gameRosterMembership' | 'gameSalaryZero' | 'marketValue' | 'gameMarketReference' | 'reviewedRealMarket'> & { transferContext?: 'GAME' | 'REAL'; salary?: VerifiedSalary | null }

/** Public display only: identical inputs for complete cards and compact rows. */
export function playerCardEconomics(player: Omit<Input, 'id'> & { id?: string }, locale: Locale) {
  const context = player.transferContext ?? 'GAME'
  const freeAgent = confirmedEconomicFreeAgent(player, context)
  const zeroGameEconomics = freeAgent || zeroGameFreeAgentEconomics(player, context)
  const zeroSalary = freeAgent || !player.careerEconomicCells?.salary && zeroGameSalary(player, context)
  const observed = zeroSalary ? null : displaySalary(player.salary, locale)
  const published = !zeroSalary && player.id ? wagePresentation(player.wage, player.id, locale) : null
  const salary = (freeAgent ? undefined : player.careerEconomicCells?.salary?.value) ??
    (zeroSalary ? formatCompactCurrency(0, locale) : published?.value ?? observed ?? '—')
  const reference = context === 'REAL' ? player.reviewedRealMarket : player.gameMarketReference
  return { freeAgent, zeroGameEconomics, zeroSalary,
    salary: formatCompactCurrency(withoutWeeklyUnit(salary) ?? salary, locale),
    market: freeAgent ? formatCompactCurrency(0, locale) : player.marketValue !== null
      ? formatCompactCurrency(player.marketValue, locale) : reference ? formatCompactCurrency(reference.value, locale) : '—',
  }
}
