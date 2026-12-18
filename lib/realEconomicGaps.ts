import type { CareerEconomicCells, EconomicCell } from './fc27Economics'
import { formatResearchContract } from './researchContractPresentation'

export type VerifiedClubContract = Readonly<{
  playerId: string
  eaId: string
  birthDate?: string
  contract: Readonly<{ expiresYear: number; expiresMonth?: number; expiresDay?: number; loanLender?: boolean; reported?: boolean; context: string; precision: string; club: string; source: string }>
}>

export function verifiedClubContractCell(entry: VerifiedClubContract | undefined, playerId: string,
  eaId: string | null | undefined, locale: 'pt' | 'en', birthDate?: string | null): EconomicCell | null {
  if (!entry || entry.playerId !== playerId || entry.eaId !== eaId) return null
  const { context, precision, club, source, expiresYear, expiresMonth, expiresDay, loanLender, reported } = entry.contract
  if (entry.birthDate !== undefined && birthDate !== undefined && birthDate !== entry.birthDate) return null
  if (context !== 'REAL' || !Number.isInteger(expiresYear) ||
      expiresYear < 1900 || expiresYear > 2200 || !club.trim() || !source.startsWith('https://')) return null
  if (precision !== 'YEAR' && (!['MONTH', 'DAY'].includes(precision) || expiresMonth === undefined ||
      !Number.isInteger(expiresMonth) || expiresMonth < 1 || expiresMonth > 12)) return null
  const month = expiresYear + '-' + String(expiresMonth).padStart(2, '0')
  const until = precision === 'DAY' ? month + '-' + String(expiresDay).padStart(2, '0') :
    precision === 'MONTH' ? month : String(expiresYear)
  if (precision === 'DAY' && (!entry.birthDate || birthDate !== entry.birthDate || !realEvidenceDate(until))) return null
  const label = loanLender ? (locale === 'pt' ? 'Contrato principal · ' : 'Parent club contract · ')
    : reported ? (locale === 'pt' ? 'Referência contratual · ' : 'Documented contract reference · ')
      : (locale === 'pt' ? 'Comunicado oficial · ' : 'Official announcement · ')
  return { value: formatResearchContract({ until, precision: precision as 'DAY' | 'MONTH' | 'YEAR' }, locale), source: label + club, sourceUrl: source }
}

export const realEvidenceDate = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day

export type ReviewedRealClub = Readonly<{
  playerId: string; eaId: string; birthDate: string; club: string; source: string; identitySource: string
  checkedOn: string; reviewAfter: string
  provisional?: boolean
  loan?: { lender: string; endsAt: string }
  market?: { amount: number; currency: 'EUR'; provider: 'OpenFootballBase'; season: '2026/27'; snapshotDate: string; playerQid: string }
  clause?: { amount: number; currency: 'EUR'; scope: 'INTERNATIONAL'; evidenceDate: string; source: string }
  salary?: { amount: number; currency: 'EUR' | 'GBP' | 'USD'; period: 'WEEK'; evidenceDate: string; source: string }
}>

export function reviewedRealClub(entry: ReviewedRealClub | undefined,
  identity: { id: string; eaId?: string | null; dateOfBirth?: string | null }, today: string) {
  if (!entry || entry.playerId !== identity.id || entry.eaId !== identity.eaId || entry.birthDate !== identity.dateOfBirth ||
    !entry.club.trim() || !entry.source.startsWith('https://') || !entry.identitySource.startsWith('https://') ||
    ![entry.birthDate, entry.checkedOn, entry.reviewAfter, today].every(realEvidenceDate) ||
    today < entry.checkedOn || today > entry.reviewAfter) return null
  if (entry.loan && (!realEvidenceDate(entry.loan.endsAt) || entry.loan.endsAt < today ||
      !entry.loan.lender.trim() || entry.loan.lender === entry.club)) return null
  return entry
}

export function reviewedRealMarketCell(entry: ReviewedRealClub | null, currentClub: string | null | undefined,
  locale: 'pt' | 'en'): EconomicCell | null {
  const market = entry?.market
  if (!entry || !market || (currentClub && currentClub !== entry.club) || market.provider !== 'OpenFootballBase' ||
    market.currency !== 'EUR' || !Number.isSafeInteger(market.amount) || market.amount <= 0 ||
    !realEvidenceDate(market.snapshotDate) || market.snapshotDate > entry.checkedOn || !/^Q[1-9]\d*$/.test(market.playerQid)) return null
  return {
    value: new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style:'currency', currency:market.currency,
      currencyDisplay:'code', maximumFractionDigits:0 }).format(market.amount),
    source: (locale === 'pt' ? 'Estimativa externa' : 'External estimate') + ' · OpenFootballBase · ' + market.season,
    sourceUrl: 'https://github.com/florentfougeres/OpenFootballBase-Data/releases/tag/data-1.54.0',
  }
}

export function reviewedRealClauseCell(entry: ReviewedRealClub | null, currentClub: string | null | undefined,
  locale: 'pt' | 'en'): EconomicCell | null {
  const clause = entry?.clause
  if (!entry || !clause || (currentClub && currentClub !== entry.club) || clause.scope !== 'INTERNATIONAL' ||
    clause.currency !== 'EUR' || !Number.isSafeInteger(clause.amount) || clause.amount <= 0 ||
    !realEvidenceDate(clause.evidenceDate) || clause.evidenceDate > entry.checkedOn ||
    !clause.source.startsWith('https://')) return null
  return {
    value: new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style: 'currency', currency: clause.currency,
      currencyDisplay: 'code', maximumFractionDigits: 0 }).format(clause.amount),
    source: (locale === 'pt' ? 'Cláusula internacional reportada' : 'Reported international release clause') + ' · ' + clause.evidenceDate,
    sourceUrl: clause.source,
  }
}

export function reviewedRealSalaryCell(entry: ReviewedRealClub | null, currentClub: string | null | undefined,
  locale: 'pt' | 'en'): EconomicCell | null {
  const salary = entry?.salary
  if (!entry || !salary || (currentClub && currentClub !== entry.club) || salary.period !== 'WEEK' ||
    !['EUR', 'GBP', 'USD'].includes(salary.currency) || !Number.isSafeInteger(salary.amount) || salary.amount <= 0 ||
    !realEvidenceDate(salary.evidenceDate) || salary.evidenceDate > entry.checkedOn ||
    !salary.source.startsWith('https://')) return null
  return {
    value: new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style: 'currency', currency: salary.currency,
      currencyDisplay: 'code', maximumFractionDigits: 0 }).format(salary.amount),
    source: (locale === 'pt' ? 'Salário semanal documentado' : 'Documented weekly salary') + ' · ' + salary.evidenceDate,
    sourceUrl: salary.source,
  }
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
