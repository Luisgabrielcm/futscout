import assert from 'node:assert/strict'
import test from 'node:test'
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
  assert.equal([...ids].filter(id => fc27ClubGameData(id).budgetEur !== null).length, 599)
})

test('star bands and reference budgets use EA team IDs, not names or club worth', () => {
  assert.deepEqual(fc27ClubGameData('22'), { stars: 4.5, budgetEur: 61_620_000 })
  assert.deepEqual(fc27ClubGameData('32'), { stars: 4, budgetEur: 78_450_000 })
  assert.deepEqual(fc27ClubGameData('171'), { stars: 2.5, budgetEur: 7_470_000 })
  assert.deepEqual(fc27ClubGameData('132681'), { stars: 0.5, budgetEur: null })
  assert.deepEqual(fc27ClubGameData('131461'), { stars: 0.5, budgetEur: null })
  for (const id of ['Borussia Dortmund', '00022', '999999', '', null]) {
    assert.deepEqual(fc27ClubGameData(id), { stars: null, budgetEur: null })
  }
})
