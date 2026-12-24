import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyReviewedPreliminaryBatch, gamePreliminaryMarketAmount, samePreliminaryPricingInputs } from '../lib/preliminaryMarket'
import type { SelectedEaRow } from '../lib/selectedEaCatalog.server'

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

test('reviewed proposals bind to the snapshot, exact identity and club', () => {
  const snapshotSha256='a'.repeat(64)
  const row = {playerId:'owner', birthDate:'2000-01-01', available:true, club:{eaId:'7'}} as SelectedEaRow
  const batch = { snapshotSha256, observations:[{eaId:'42', playerId:'owner', birthDate:'2000-01-01',
    eaClubId:'7', amount:62000, currency:'EUR' as const, policyVersion:'futscout-preliminary-market-v1' as const,
    inputSha256:'b'.repeat(64), snapshotSha256}] }
  const catalog = {sourceSha256:snapshotSha256,players:{'42':row}}
  assert.throws(()=>applyReviewedPreliminaryBatch(catalog,{...batch,snapshotSha256:'b'.repeat(64)}),/SCOPE/)
  assert.throws(()=>applyReviewedPreliminaryBatch(catalog,{...batch,observations:[{...batch.observations[0],eaClubId:'9'}]}),/IDENTITY/)
  applyReviewedPreliminaryBatch(catalog,batch)
  assert.equal(row.preliminaryMarket?.amount,62000)
})

test('a prior estimate can survive a new roster only with the same verified pricing inputs', () => {
  const raw = { overallrating:63, potential:72, shortpassing:64, preferredposition1:14 }
  assert(samePreliminaryPricingInputs(raw,{...raw,jerseynumber:21},'tier+league+team','tier+league+team'))
  assert(!samePreliminaryPricingInputs(raw,{...raw,potential:73},'tier+league+team','tier+league+team'))
  assert(!samePreliminaryPricingInputs(raw,{...raw},'tier+league+team','changed-team'))
  assert(!samePreliminaryPricingInputs(raw,{...raw},undefined,undefined))
})