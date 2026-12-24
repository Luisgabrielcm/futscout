import type { NativeInput, NativeRow } from './eaWeeklyCatalog'
import type { SelectedEaRow } from './selectedEaCatalog.server'

/** Carry the latest verified observation only across the same Game player and club. */
export function preserveNativeEconomics(previous: SelectedEaRow | undefined, current: SelectedEaRow, nativeContractYear?: number) {
  if (!previous?.available || !current.available || previous.playerId !== current.playerId ||
      previous.birthDate !== current.birthDate ||
      (previous.gameBirthDate ?? previous.birthDate) !== (current.gameBirthDate ?? current.birthDate) ||
      !current.club || previous.club?.eaId !== current.club.eaId) return

  const scouting = previous.careerScouting
  if (scouting && validCareerScouting(current, scouting)) {
    const changedYear = scouting.contractYear !== undefined && nativeContractYear !== undefined &&
      nativeContractYear !== scouting.contractYear
    current.careerScouting ??= changedYear ? { ...scouting, contractYear: undefined, careerDate: undefined } : scouting
  }
  // A complete table with no loan row returns null and supersedes an earlier loan.
  if (current.gameLoan === undefined && previous.gameLoan) current.gameLoan = previous.gameLoan
  if (current.gameLoan !== null || previous.gameLoan !== null || !previous.contractUntilYear) return
  if (current.contractUntilYear === undefined) {
    current.contractUntilYear = previous.contractUntilYear
    current.contractRosterVersion = previous.contractRosterVersion ?? previous.lastVersion
  }
  if (current.contractUntilYear !== previous.contractUntilYear) return
  if (previous.careerMoney) current.careerMoney = { ...previous.careerMoney, ...current.careerMoney }
  const observedWage = current.careerMoney?.WAGE_WEEKLY
  if ((observedWage && observedWage.currency !== 'USD') || current.squadWeeklyWageEur !== undefined || previous.squadWeeklyWageEur === undefined) return
  current.squadWeeklyWageEur = previous.squadWeeklyWageEur
  current.squadWageRosterVersion = previous.squadWageRosterVersion ?? previous.lastVersion
}

const periods = { WAGE_WEEKLY: 'WEEK', MARKET_VALUE: 'VALUATION', RELEASE_CLAUSE: 'TOTAL' } as const
export type MoneyField = keyof typeof periods
export type CareerCurrency = 'EUR' | 'USD'
export type CareerObservation = {
  amount: number; currency?: CareerCurrency; releaseClauseAbsent?: true
  rosterVersion: string; careerSaveSha256: string; evidenceSha256: string
}
export type CareerMoney = Partial<Record<MoneyField, CareerObservation>>
const digest = /^[a-f0-9]{64}$/
export type CareerScoutingObservation = {
  currency: 'USD'
  weeklyWage: number
  displayedXvt: number
  xvtDisplayStep: number
  borrower: string
  lender: string
  loanUntil: string
  contractYear?: number
  careerDate?: string
  careerSaveSha256: string
  photoSha256: string
}

export function validCareerScouting(row: SelectedEaRow, value: CareerScoutingObservation) {
  return !!value && row.available && !row.gameFreeAgent && !!row.gameLoan && !!row.club &&
    value.borrower === row.club.eaId && value.lender === row.gameLoan.parent.eaTeamId &&
    value.loanUntil === row.gameLoan.until && value.currency === 'USD' &&
    Number.isSafeInteger(value.weeklyWage) && value.weeklyWage > 0 &&
    Number.isSafeInteger(value.displayedXvt) && value.displayedXvt > 0 &&
    [100, 100000].includes(value.xvtDisplayStep) && value.displayedXvt % value.xvtDisplayStep === 0 &&
    (value.contractYear === undefined && value.careerDate === undefined ||
      typeof value.contractYear === 'number' && Number.isInteger(value.contractYear) && value.contractYear >= 2000 && value.contractYear <= 2120 &&
      typeof value.careerDate === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value.careerDate) &&
      !Number.isNaN(Date.parse(value.careerDate)) && new Date(value.careerDate).toISOString().slice(0, 10) === value.careerDate) &&
    digest.test(value.careerSaveSha256) && digest.test(value.photoSha256)
}
const isMoneyField = (key: string): key is MoneyField => Object.hasOwn(periods, key)

export function validCareerMoney(money: CareerMoney, version: string) {
  return money && typeof money === 'object' && !Array.isArray(money) &&
    Object.entries(money).every(([field, value]) => isMoneyField(field) && value && Number.isSafeInteger(value.amount) &&
      (value.currency === undefined || value.currency === 'EUR' || value.currency === 'USD') &&
      (value.releaseClauseAbsent === undefined ? value.amount > 0 : field === 'RELEASE_CLAUSE' &&
        value.releaseClauseAbsent === true && value.amount === 0) && /^[1-9]\d*$/.test(value.rosterVersion) && Number(value.rosterVersion) <= Number(version) &&
      digest.test(value.careerSaveSha256) && digest.test(value.evidenceSha256))
}

type Candidate = {
  eaId: string; field: string; action: string; value: unknown; context: string; currency: string; period: string
  squadSha256: string; squadVersion: string; birthRaw: number; club: string; contractYear: number
  careerSaveSha256: string; evidenceSha256: string
}

export function reviewedCareerMoney(receipt: {
  sourceVersion: string; sourceSha256: string; productionWrites: number; candidates: Candidate[]
}, snapshot: Pick<NativeInput, 'version' | 'sha256'>) {
  if (receipt.sourceVersion !== snapshot.version || receipt.sourceSha256 !== snapshot.sha256 ||
      receipt.productionWrites !== 0 || !Array.isArray(receipt.candidates)) throw Error('EA_RELEASE_ECONOMICS_RECEIPT_SCOPE')
  const byPlayer = new Map<string, Map<MoneyField, Candidate>>()
  for (const candidate of receipt.candidates) {
    const field = candidate.field
    if (!isMoneyField(field)) continue
    const fields = byPlayer.get(candidate.eaId) ?? new Map<MoneyField, Candidate>()
    const absent = candidate.action === 'OBSERVE_NO_RELEASE_CLAUSE' && field === 'RELEASE_CLAUSE' && candidate.value === null
    const value = candidate.action === 'UPSERT_REFERENCE' && Number.isSafeInteger(candidate.value) && Number(candidate.value) > 0
    if (!/^[1-9]\d*$/.test(candidate.eaId) || fields.has(field) || (!value && !absent) ||
        candidate.context !== 'GAME' || (candidate.currency !== 'EUR' && candidate.currency !== 'USD') || candidate.period !== periods[field] ||
        candidate.squadSha256 !== snapshot.sha256 || candidate.squadVersion !== snapshot.version ||
        !digest.test(candidate.careerSaveSha256) || !digest.test(candidate.evidenceSha256))
      throw Error('EA_RELEASE_ECONOMICS_REFERENCE')
    fields.set(field, candidate)
    byPlayer.set(candidate.eaId, fields)
  }
  return (eaId: string, raw: NativeRow, row: SelectedEaRow) => {
    const candidates = byPlayer.get(eaId)
    if (!candidates || !row.available || !row.club || row.gameLoan !== null || !row.contractUntilYear) return
    for (const [field, candidate] of candidates) {
      if (candidate.birthRaw !== raw.birthdate || candidate.club !== row.club.eaId ||
          candidate.contractYear !== row.contractUntilYear) throw Error('EA_RELEASE_ECONOMICS_PLAYER_CONTEXT')
      row.careerMoney ??= {}
      row.careerMoney[field] = { amount: Number(candidate.value), rosterVersion: snapshot.version,
        currency: candidate.currency === 'USD' ? 'USD' : 'EUR',
        ...(candidate.action === 'OBSERVE_NO_RELEASE_CLAUSE' ? { releaseClauseAbsent: true } : {}),
        careerSaveSha256: candidate.careerSaveSha256, evidenceSha256: candidate.evidenceSha256 }
    }
  }
}
