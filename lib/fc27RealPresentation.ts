import type { ManualEconomic } from '../services/adminEconomic.server'
import { wagePresentation, type PublishedWage } from './wagePublication'
import type { CareerEconomicCells } from './fc27Economics'
import { formatEconomicCurrency, formatEconomicDay } from './economicFormatting'

export function existingRealEconomicCells(manual: ManualEconomic | undefined, wage: PublishedWage | undefined,
  playerId: string, locale: 'pt' | 'en'): CareerEconomicCells {
  const salary = wagePresentation(wage, playerId, locale)
  const source = locale === 'pt' ? 'Registro existente' : 'Existing record'
  const clause = manual?.clause
  return { salary: salary ? { value: salary.value, source: `${salary.label} · ${salary.detail}` } : null,
    contract: manual?.contract?.until ? { value: formatEconomicDay(new Date(manual.contract.until + 'T00:00:00Z'), locale), source } : null,
    clause: clause?.status === 'NO' ? { value: locale === 'pt' ? 'Sem cláusula' : 'No clause', source } :
      clause?.status === 'YES' ? { value: clause.amount && clause.currency ? formatEconomicCurrency(Number(clause.amount), clause.currency, locale)
        : locale === 'pt' ? 'Cláusula informada — valor indisponível' : 'Clause reported — amount unavailable', source } : null }
}
