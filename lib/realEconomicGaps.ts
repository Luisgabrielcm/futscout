import type { CareerEconomicCells, EconomicCell } from './fc27Economics'
import { formatResearchContract } from './researchContractPresentation'

export type VerifiedClubContract = Readonly<{
  playerId: string
  eaId: string
  contract: Readonly<{ expiresYear: number; expiresMonth?: number; loanLender?: boolean; context: string; precision: string; club: string; source: string }>
}>

export function verifiedClubContractCell(entry: VerifiedClubContract | undefined, playerId: string,
  eaId: string | null | undefined, locale: 'pt' | 'en'): EconomicCell | null {
  if (!entry || entry.playerId !== playerId || entry.eaId !== eaId) return null
  const { context, precision, club, source, expiresYear, expiresMonth, loanLender } = entry.contract
  if (context !== 'REAL' || !Number.isInteger(expiresYear) ||
      expiresYear < 1900 || expiresYear > 2200 || !club.trim() || !source.startsWith('https://')) return null
  if (precision !== 'YEAR' && (precision !== 'MONTH' || expiresMonth === undefined ||
      !Number.isInteger(expiresMonth) || expiresMonth < 1 || expiresMonth > 12)) return null
  const until = precision === 'MONTH' ? expiresYear + '-' + String(expiresMonth).padStart(2, '0') : String(expiresYear)
  const label = loanLender ? (locale === 'pt' ? 'Contrato principal · ' : 'Parent club contract · ')
    : (locale === 'pt' ? 'Comunicado oficial · ' : 'Official announcement · ')
  return { value: formatResearchContract({ until, precision }, locale), source: label + club, sourceUrl: source }
}

export type RealGapField = keyof CareerEconomicCells
export type PublishedGameGap = Readonly<{
  values: Readonly<{ pt: string; en: string }>
  sourceContext: 'GAME'
  verifiedReal: false
  provenance: Readonly<Record<string, unknown>>
}>
export type PublishedGameGapEntry = Readonly<{
  playerId: string; eaId: string
  fields: Readonly<Partial<Record<RealGapField, PublishedGameGap>>>
}>

/** Frozen, exact-player references. These never become verified REAL_WORLD states. */
export function gameGapCells(entry: PublishedGameGapEntry | undefined, playerId: string,
  eaId: string | null | undefined, locale: 'pt' | 'en'): CareerEconomicCells {
  const result: CareerEconomicCells = { salary: null, contract: null, clause: null }
  if (!entry || entry.playerId !== playerId || entry.eaId !== eaId) return result
  for (const field of ['salary', 'contract', 'clause'] as const) {
    const reference = entry.fields[field]
    if (reference?.sourceContext !== 'GAME' || reference.verifiedReal !== false) continue
    const value = reference.values[locale]
    if (typeof value !== 'string' || !value.trim() || value === '—') continue
    result[field] = { value, source: locale === 'pt' ? 'Referência Game publicada · dado real não confirmado' : 'Published Game reference · real-world figure unverified' }
  }
  return result
}

/** Existing values (including zero/NO) and owner-owned missing fields win individually. */
export function fillRealEconomicGaps(existing: CareerEconomicCells, references: CareerEconomicCells,
  protectedFields: Partial<Record<RealGapField, boolean>> = {}): CareerEconomicCells {
  const result = { ...existing }
  for (const field of ['salary', 'contract', 'clause'] as const) {
    if (!protectedFields[field] && result[field] === null && references[field] !== null)
      result[field] = references[field] as EconomicCell
  }
  return result
}
