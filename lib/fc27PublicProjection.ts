import type { CareerEconomicCells, CareerEconomicView } from './fc27Economics'
import { catalogEconomics } from './fc27CatalogEconomics'
import type { ManualEconomic } from '../services/adminEconomic.server'
import type { ResearchEconomic } from '../services/researchEconomicRead.server'
import type { PublishedWage } from './wagePublication'
import { publicEconomicOverlay, publicClause, publicContractUntil } from './publicEconomicOverlay'

// Retirement must come from an already validated Real membership projection,
// never from save absence, an empty club, licensing or the salary amount.
export function projectFC27PublicEconomics(context: 'GAME' | 'REAL', game: CareerEconomicView | undefined,
  manual: ManualEconomic | undefined, research: ResearchEconomic | undefined, wage: PublishedWage | undefined,
  id: string, locale: 'pt' | 'en', retiredConfirmed = false, gameEconomicsExcluded = false) {
  const base = catalogEconomics(context, game, manual, wage, id, locale)
  const overlay = publicEconomicOverlay(manual, research)
  const useOverlay = context === 'REAL' || !game && !gameEconomicsExcluded
  let cells: CareerEconomicCells | undefined
  // Filters/sorts inspect only numbers. Format the selected page on demand;
  // every numeric decision still comes from the same authenticated snapshot.
  const result = { weeklyEur: base.weeklyEur, contractYear: base.contractYear, clauseEur: base.clauseEur,
    get cells(): CareerEconomicCells {
      if (cells) return cells
      cells = { ...base.cells }
      const source = context === 'REAL' ? locale === 'pt' ? 'Registro real existente' : 'Existing Real record'
        : locale === 'pt' ? 'Registro Game existente' : 'Existing Game record'
      if (useOverlay && overlay.contract) cells.contract = { value: publicContractUntil(overlay, locale), source }
      if (useOverlay && overlay.clause && overlay.clause.status !== 'UNKNOWN') cells.clause = { value: publicClause(overlay, locale), source }
      if (context === 'REAL' && retiredConfirmed) cells.salary = { value: locale === 'pt' ? '€ 0/semana' : '€ 0/week',
        source: locale === 'pt' ? 'Aposentadoria confirmada · salário esportivo atual' : 'Confirmed retirement · current sporting salary' }
      return cells
    } }
  // When the save has no eligible row, the Game profile already retains this
  // published overlay unless its existing Game binding excludes these fields.
  // Use that same distinction for catalogue filters and ordering.
  if (context === 'GAME' && !game && !gameEconomicsExcluded) {
    if (overlay.contract) {
      result.contractYear = Number(overlay.contract.until.slice(0, 4))
    }
    if (overlay.clause && overlay.clause.status !== 'UNKNOWN') {
      result.clauseEur = overlay.clause.status === 'YES' && overlay.clause.currency === 'EUR' && overlay.clause.amount
        ? Number(overlay.clause.amount) : null
    }
  }
  if (context === 'REAL') {
    if (overlay.contract) {
      result.contractYear = Number(overlay.contract.until.slice(0, 4))
    }
    if (overlay.clause && overlay.clause.status !== 'UNKNOWN') {
      result.clauseEur = overlay.clause.status === 'YES' && overlay.clause.currency === 'EUR' && overlay.clause.amount ? Number(overlay.clause.amount) : null
    }
    if (retiredConfirmed) {
      result.weeklyEur = 0
    }
  }
  return result
}
