import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gamePreliminaryMarketAmount } from '../lib/preliminaryMarket'

test('the preliminary value appears only in a verified Game market gap', () => {
  const proposal = { amount: 120000 }
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', 'MISSING_CURRENT', null, false, false), 120000)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'REAL', 'MISSING_CURRENT', null, false, false), null)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', 'MISSING_CURRENT', null, false, true), null)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', 'MISSING_CURRENT', null, true, false), null)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', 'READY', 245000, false, false), null)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', 'PUBLICATION_HELD', null, false, false), null)
  assert.equal(gamePreliminaryMarketAmount(proposal, 'GAME', undefined, null, false, false), null)
})
