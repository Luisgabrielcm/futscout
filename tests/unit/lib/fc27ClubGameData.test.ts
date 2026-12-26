import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import snapshot from '../../../lib/data/fc27ClubGameData.json'
import leagues from '../../../lib/fc27CareerLeagues1202.json'
import { fc27ClubGameData } from '../../../lib/fc27ClubGameData'

test('native FC27 base boundaries cover the entire overall scale without overlaps', () => {
  assert.equal(Object.keys(snapshot.clubs).length, 870)
  for (let overall = 0; overall <= 99; overall++) {
    assert.equal(snapshot.starBoundaries.filter(b => b.starratingfrom <= overall && overall <= b.starratingto).length, 1)
  }
  const ids = new Set(leagues.flatMap(league => league.clubEaIds))
  assert.equal(ids.size, 611)
  assert.equal([...ids].filter(id => fc27ClubGameData(id).stars !== null).length, 611)
  assert.equal([...ids].filter(id => fc27ClubGameData(id).budgetEur !== null).length, 606)
})

test('the supplemental evidence changes only the empty Rapid budget', () => {
  const original = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = original.clubs
  clubs['310'][1] = null
  for (const id of ['110749', '131464', '113301']) clubs[id][1] = null
  for (const id of ['1961', '4', '149']) clubs[id][1] = null
  assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
    'ddfb2e0cbcde2d5f419e2a8d346ec40605472d090bc7bd27b28a6da85633fa58')
  const evidence = (snapshot.clubs['310'][1] as { evidence: { eaTeamId: number; htmlSha256: string } }).evidence
  assert.equal(evidence.eaTeamId, 310)
  assert.equal(evidence.htmlSha256, 'b2cc69975599fb071953398dd44f50996fd0413ca5070856c0ba9ebc85e8a48d')
})

test('three first-season references preserve the complete 600-budget baseline', () => {
  const original = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = original.clubs
  for (const id of ['110749', '131464', '113301']) clubs[id][1] = null
  for (const [id, amount] of [['1961', 7_380_000], ['4', 5_610_000], ['149', 4_850_000]] as const) {
    assert.equal(fc27ClubGameData(id).budgetEur, amount)
    clubs[id][1] = null
  }
  assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
    '03c1a7ad77212ba853c8eb6697a38ec7e80e204830a5b0f74ac3f2609f6a03b5')
})

test('three reviewed starting references preserve every earlier budget and star', () => {
  const original = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = original.clubs
  for (const [id, amount] of [['110749', 3_200_000], ['131464', 3_300_000], ['113301', 680_000]] as const) {
    assert.equal(fc27ClubGameData(id).budgetEur, amount)
    clubs[id][1] = null
  }
  assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
    '947a3b309ed76db4e9385d9d9a89810b83c4831c2f9497416b39bcbbbdcf8147')
})

test('star bands and reference budgets use EA team IDs, not names or club worth', () => {
  assert.deepEqual(fc27ClubGameData('22'), { stars: 4.5, budgetEur: 61_620_000 })
  assert.deepEqual(fc27ClubGameData('32'), { stars: 4, budgetEur: 78_450_000 })
  assert.deepEqual(fc27ClubGameData('171'), { stars: 2.5, budgetEur: 7_470_000 })
  assert.deepEqual(fc27ClubGameData('132681'), { stars: 0.5, budgetEur: null })
  assert.deepEqual(fc27ClubGameData('131461'), { stars: 0.5, budgetEur: null })
  assert.equal(fc27ClubGameData('310').budgetEur, 3_820_000)
  assert.equal(fc27ClubGameData('113301').budgetEur, 680_000)
  for (const id of ['Borussia Dortmund', '00022', '999999', '', null]) {
    assert.deepEqual(fc27ClubGameData(id), { stars: null, budgetEur: null })
  }
})
