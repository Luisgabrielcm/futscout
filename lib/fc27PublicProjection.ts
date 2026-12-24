import { squadGameContractCell, type CareerEconomicView } from './fc27Economics'
import { catalogEconomics } from './fc27CatalogEconomics'
import type { ManualEconomic } from '../services/adminEconomic.server'
import type { ResearchEconomic } from '../services/researchEconomicRead.server'
import type { PublishedWage } from './wagePublication'
import { formatCurrency } from '../utils/formatCurrency'
import { freeAgentContractLabel, publicEconomicOverlay, publicClause, publicContractUntil } from './publicEconomicOverlay'

// Retirement must come from an already validated Real membership projection,
// never from save absence, an empty club, licensing or the salary amount.
export function projectFC27PublicEconomics(context: 'GAME' | 'REAL', game: CareerEconomicView | undefined,
  manual: ManualEconomic | undefined, research: ResearchEconomic | undefined, wage: PublishedWage | undefined,
  id: string, locale: 'pt' | 'en', retiredConfirmed = false, gameEconomicsExcluded = false, freeAgentConfirmed = false) {
  if (freeAgentConfirmed) {
    const source = locale === 'pt' ? 'Agente livre confirmado' : 'Confirmed free agent'
    const zero = formatCurrency(0, locale)
    return { weeklyEur: 0, contractYear: null, clauseEur: 0,
      cells: { salary: { value: zero, source }, contract: { value: freeAgentContractLabel(locale), source }, clause: { value: zero, source } } }
  }
  const result = catalogEconomics(context, game, manual, wage, id, locale)
  // When the save has no eligible row, the Game profile already retains this
  // published overlay unless its existing Game binding excludes these fields.
  // Use that same distinction for catalogue filters and ordering.
  if (context === 'GAME' && (!game || game.squadContractYear) && !gameEconomicsExcluded) {
    const overlay = publicEconomicOverlay(manual, research)
    const source = locale === 'pt' ? 'Registro Game existente' : 'Existing Game record'
    if (overlay.contract) {
      result.contractYear = Number(overlay.contract.until.slice(0, 4))
      result.cells.contract = { value: publicContractUntil(overlay, locale), source }
    }
    const squadContract = squadGameContractCell(game, locale)
    if (!result.cells.contract && squadContract && game?.squadContractYear) {
      result.contractYear = game.squadContractYear
      result.cells.contract = squadContract
    }
    if (overlay.clause && overlay.clause.status !== 'UNKNOWN') {
      result.clauseEur = overlay.clause.status === 'YES' && overlay.clause.currency === 'EUR' && overlay.clause.amount
        ? Number(overlay.clause.amount) : null
      result.cells.clause = { value: publicClause(overlay, locale), source }
    }
  }
  if (context === 'REAL') {
    const overlay = publicEconomicOverlay(manual, research)
    if (overlay.contract) {
      result.contractYear = Number(overlay.contract.until.slice(0, 4))
      result.cells.contract = { value: publicContractUntil(overlay, locale), source: locale === 'pt' ? 'Registro real existente' : 'Existing Real record' }
    }
    if (overlay.clause && overlay.clause.status !== 'UNKNOWN') {
      result.clauseEur = overlay.clause.status === 'YES' && overlay.clause.currency === 'EUR' && overlay.clause.amount ? Number(overlay.clause.amount) : null
      result.cells.clause = { value: publicClause(overlay, locale), source: locale === 'pt' ? 'Registro real existente' : 'Existing Real record' }
    }
    if (retiredConfirmed) {
      result.weeklyEur = 0
      result.cells.salary = { value: locale === 'pt' ? '€ 0/semana' : '€ 0/week',
        source: locale === 'pt' ? 'Aposentadoria confirmada · salário esportivo atual' : 'Confirmed retirement · current sporting salary' }
    }
  }
  return result
}
