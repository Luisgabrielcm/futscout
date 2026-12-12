import type { CareerEconomicCells, EconomicCell } from './fc27Economics'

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
    result[field] = { value, source: 'Published GAME reference; not verified real-world information' }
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
