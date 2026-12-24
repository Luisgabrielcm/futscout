import assert from 'node:assert/strict'
import test from 'node:test'
import { realGameEconomicFallback } from '../../../lib/realEconomicGameFallback'
import { fillRealEconomicGaps } from '../../../lib/realEconomicGaps'

const active = { available: true, lastVersion: '1202', club: { eaId: '1', name: 'Club', shirt: null },
  squadWeeklyWageEur: 1500, contractUntilYear: 2029 }

test('Game references fill fields independently and retain currency, origin and year precision', () => {
  const proof = { amount: 3200, currency: 'USD' as const, rosterVersion: '1202',
    evidenceSha256: 'a'.repeat(64), careerSaveSha256: 'b'.repeat(64) }
  const row = { ...active, careerMoney: {
    WAGE_WEEKLY: proof, MARKET_VALUE: { ...proof, amount: 550000 }, RELEASE_CLAUSE: { ...proof, amount: 0, releaseClauseAbsent: true as const },
  } }
  const result = realGameEconomicFallback(row, undefined, 'pt')
  assert.match(result.market!.value, /USD/)
  assert.match(result.salary!.source, /Game.*Modo Carreira/)
  assert.equal(result.contract?.value, '2029')
  assert.equal(result.clause, null)
  assert.equal(realGameEconomicFallback({ ...row, gameFreeAgent: true }, undefined, 'pt').market, null)
  assert.equal(realGameEconomicFallback({ ...row, available: false }, undefined, 'pt').salary, null)
  const existing = { value: '30/06/2027', source: 'Clube' }
  assert.equal(fillRealEconomicGaps({ salary: null, contract: existing, clause: null }, result).contract, existing)
})

test('preliminary values keep their confidence and an empty Game clause stays unknown', () => {
  const result = realGameEconomicFallback({ ...active, preliminaryMarket: {
    amount: 420000, currency: 'EUR', eaClubId: '1', policyVersion: 'futscout-preliminary-market-v1',
    snapshotSha256: 'a'.repeat(64), inputSha256: 'b'.repeat(64),
  } }, undefined, 'en')
  assert.match(result.market!.source, /Game reference.*low confidence/)
  assert.equal(result.clause, null)
})
