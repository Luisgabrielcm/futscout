import type { ManualEconomic } from '../services/adminEconomic.server'
import { wagePresentation, type PublishedWage } from './wagePublication'
import type { CareerEconomicCells } from './fc27Economics'

export function existingRealEconomicCells(manual: ManualEconomic | undefined, wage: PublishedWage | undefined,
  playerId: string, locale: 'pt' | 'en'): CareerEconomicCells {
  const salary = wagePresentation(wage, playerId, locale)
  const source = locale === 'pt' ? 'Registro existente' : 'Existing record'
  const clause = manual?.clause
  return { salary: salary ? { value: salary.value, source: `${salary.label} · ${salary.detail}` } : null,
    contract: manual?.contract?.until ? { value: new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-GB',
      { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(manual.contract.until + 'T00:00:00Z')), source } : null,
    clause: clause?.status === 'NO' ? { value: locale === 'pt' ? 'Sem cláusula' : 'No clause', source } :
      clause?.status === 'YES' ? { value: clause.amount && clause.currency ? new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB',
        { style: 'currency', currency: clause.currency }).format(Number(clause.amount)) : locale === 'pt' ? 'Cláusula informada — valor indisponível' : 'Clause reported — amount unavailable', source } : null }
}
