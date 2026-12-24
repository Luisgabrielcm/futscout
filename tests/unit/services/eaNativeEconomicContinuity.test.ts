import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preserveNativeEconomics, reviewedCareerMoney, validCareerScouting } from '../../../lib/eaNativeEconomicContinuity'
import type { SelectedEaRow } from '../../../lib/selectedEaCatalog.server'

const hash = 'a'.repeat(64)
const make = (change: Partial<SelectedEaRow> = {}) => ({
  playerId: 'registered', birthDate: '2000-01-02', available: true, lastVersion: '1203',
  club: { eaId: '7', name: 'A', shirt: 10 }, gameLoan: null, ...change,
}) as SelectedEaRow

test('economic continuity preserves a verified wage with its original version', () => {
  const previous = make({ lastVersion: '1202', contractUntilYear: 2028, squadWeeklyWageEur: 9500 })
  const current = make()
  preserveNativeEconomics(previous, current)
  assert.equal(current.squadWeeklyWageEur, 9500)
  assert.equal(current.squadWageRosterVersion, '1202')
  assert.equal(current.contractUntilYear, 2028)
  const changed = make({ contractUntilYear: 2029 })
  preserveNativeEconomics(previous, changed)
  assert.equal(changed.squadWeeklyWageEur, undefined)
  const transferred = make({ club: { eaId: '9', name: 'B', shirt: 11 } })
  preserveNativeEconomics(previous, transferred)
  assert.equal(transferred.contractUntilYear, undefined)
})

test('loan is carried only for inconclusive source, not an explicit removal', () => {
  const loan = { parent: { eaTeamId: '10', name: 'Parent' }, until: '2027-06-30', purchaseFlag: true, futureOptionRaw: 0 }
  const previous = make({ gameLoan: loan })
  const unknown = make({ gameLoan: undefined })
  preserveNativeEconomics(previous, unknown)
  assert.deepEqual(unknown.gameLoan, loan)
  const removed = make({ gameLoan: null })
  preserveNativeEconomics(previous, removed)
  assert.equal(removed.gameLoan, null)
})

test('scouting observations carry only with the same explicit loan', () => {
  const gameLoan = { parent: { eaTeamId: '10', name: 'Parent' }, until: '2027-06-30', purchaseFlag: true, futureOptionRaw: 0 }
  const careerScouting = { currency: 'USD' as const, weeklyWage: 3000, displayedXvt: 750000, xvtDisplayStep: 100,
    borrower: '7', lender: '10', loanUntil: gameLoan.until, careerSaveSha256: hash, photoSha256: hash,
    contractYear: 2029, careerDate: '2026-07-16' }
  const previous = make({ gameLoan, careerScouting })
  const same = make({ gameLoan })
  preserveNativeEconomics(previous, same)
  assert.deepEqual(same.careerScouting, careerScouting)
  assert.equal(same.contractUntilYear, undefined)
  assert.equal(same.careerMoney, undefined)
  assert.equal(validCareerScouting(same, { ...careerScouting, careerDate: '2026-02-30' }), false)
  assert.equal(validCareerScouting(same, { ...careerScouting, contractYear: undefined }), false)
  const renewed = make({ gameLoan })
  preserveNativeEconomics(previous, renewed, 2030)
  assert.equal(renewed.careerScouting?.contractYear, undefined)
  assert.equal(renewed.careerScouting?.weeklyWage, 3000)
  for (const next of [make({ gameLoan: null }), make({ gameLoan: undefined }),
    make({ gameLoan, gameFreeAgent: true }), make({ gameLoan: { ...gameLoan, until: '2028-06-30' } })]) {
    preserveNativeEconomics(previous, next)
    assert.equal(next.careerScouting, undefined)
  }
})

test('monetary approval binds to Squad version, context, player and contract', () => {
  const record = {
    eaId: '50', field: 'MARKET_VALUE', action: 'UPSERT_REFERENCE', context: 'GAME',
    value: 500000, currency: 'EUR', period: 'VALUATION', birthRaw: 150000, club: '7', contractYear: 2028,
    squadSha256: hash, squadVersion: '1203', careerSaveSha256: hash, evidenceSha256: hash,
  }
  const sources = { sourceVersion: '1203', sourceSha256: hash, productionWrites: 0 }
  const snapshot = { version: '1203', sha256: hash }
  const apply = reviewedCareerMoney({ ...sources, candidates: [record] }, snapshot)
  const row = make({ contractUntilYear: 2028 })
  apply('50', { birthdate: 150000 }, row)
  assert.equal(row.careerMoney?.MARKET_VALUE?.amount, 500000)
  assert.throws(() => apply('50', { birthdate: 150001 }, make({ contractUntilYear: 2028 })), /PLAYER_CONTEXT/)
  assert.throws(() => reviewedCareerMoney({ ...sources, candidates: [{ ...record, value: 0 }] }, snapshot), /REFERENCE/)
  assert.throws(() => reviewedCareerMoney({ ...sources, candidates: [{ ...record, context: 'REAL' }] }, snapshot), /REFERENCE/)
  assert.throws(() => reviewedCareerMoney({ ...sources, candidates: [record] }, { ...snapshot, version: '1204' }), /SCOPE/)
})

test('USD observations preserve original currency and explicit absence is restricted to release clauses', () => {
  const snapshot = { version: '1203', sha256: hash }
  const core = { eaId: '50', context: 'GAME', currency: 'USD', birthRaw: 150000, club: '7', contractYear: 2028,
    squadSha256: hash, squadVersion: snapshot.version, careerSaveSha256: hash, evidenceSha256: hash }
  const wage = { ...core, field: 'WAGE_WEEKLY', action: 'UPSERT_REFERENCE', value: 117262, period: 'WEEK' }
  const noClause = { ...core, field: 'RELEASE_CLAUSE', action: 'OBSERVE_NO_RELEASE_CLAUSE', value: null, period: 'TOTAL' }
  const receipt = { sourceVersion: '1203', sourceSha256: hash, productionWrites: 0, candidates: [wage, noClause] }
  const player = make({ contractUntilYear: 2028 })
  reviewedCareerMoney(receipt, snapshot)('50', { birthdate: 150000 }, player)
  assert.equal(player.careerMoney?.WAGE_WEEKLY?.currency, 'USD')
  assert.equal(player.careerMoney?.RELEASE_CLAUSE?.releaseClauseAbsent, true)
  assert.equal(player.careerMoney?.RELEASE_CLAUSE?.amount, 0)
  assert.throws(() => reviewedCareerMoney({ ...receipt, candidates: [{ ...wage, value: 0 }] }, snapshot), /REFERENCE/)
})
