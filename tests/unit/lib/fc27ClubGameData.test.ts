import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import snapshot from '../../../lib/data/fc27ClubGameData.json'
import leagues from '../../../lib/fc27CareerLeagues1202.json'
import { fc27ClubGameData } from '../../../lib/fc27ClubGameData'

const reportedBudgetFinal4 = [["110967",2900000],["111012",2800000],["115517",1800000],["115693",1600000]] as const
const reportedBudget48 = [["383",46200000],["517",18200000],["567",17200000],["568",28000000],["569",14500000],["598",14300000],["1035",15600000],["1041",19000000],["1043",42700000],["1053",12700000],["1629",19700000],["101097",2400000],["101099",7400000],["101101",9100000],["101103",6300000],["101104",6000000],["101105",8800000],["101108",9500000],["101110",11100000],["110968",6900000],["110975",8000000],["110981",9600000],["110982",3100000],["110986",7000000],["110989",3300000],["110991",3000000],["111008",5100000],["111011",4700000],["111013",6700000],["111014",6600000],["111325",10400000],["111328",2800000],["111722",5100000],["111975",5300000],["112112",3600000],["112116",3500000],["112472",12700000],["112659",1500000],["112705",4000000],["112716",10000000],["112853",2300000],["112868",4400000],["112908",5300000],["113143",4200000],["114577",3000000],["114578",1200000],["114611",3800000],["131826",2200000]] as const
const sofifaIds = ["132681","1598","112638","131461","112372","264","211","280","111701","263","266","101047","393","1884","1874","267","101059","101100","110468","100135","113888","100325","110075","543","143","278"]
function beforeSoFifa() {
  const original = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = original.clubs
  for (const id of sofifaIds) clubs[id][1] = null
  for (const [id] of reportedBudget48) clubs[id][1] = null
  for (const [id] of reportedBudgetFinal4) clubs[id][1] = null
  return original
}


test('native FC27 base boundaries cover the entire overall scale without overlaps', () => {
  assert.equal(Object.keys(snapshot.clubs).length, 870)
  for (let overall = 0; overall <= 99; overall++) {
    assert.equal(snapshot.starBoundaries.filter(b => b.starratingfrom <= overall && overall <= b.starratingto).length, 1)
  }
  const ids = new Set(leagues.flatMap(league => league.clubEaIds))
  assert.equal(ids.size, 611)
  assert.equal([...ids].filter(id => fc27ClubGameData(id).stars !== null).length, 611)
  assert.equal([...ids].filter(id => fc27ClubGameData(id).budgetEur !== null).length, 611)
})

test('the supplemental evidence changes only the empty Rapid budget', () => {
  const original = beforeSoFifa()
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
  const original = beforeSoFifa()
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
  const original = beforeSoFifa()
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
  assert.deepEqual(fc27ClubGameData('132681'), { stars: 0.5, budgetEur: 363_000 })
  assert.deepEqual(fc27ClubGameData('131461'), { stars: 0.5, budgetEur: 627_000 })
  assert.equal(fc27ClubGameData('310').budgetEur, 3_820_000)
  assert.equal(fc27ClubGameData('113301').budgetEur, 680_000)
  for (const id of ['Borussia Dortmund', '00022', '999999', '', null]) {
    assert.deepEqual(fc27ClubGameData(id), { stars: null, budgetEur: null })
  }
})

test('SoFIFA fills only the 26 empty IDs and preserves the complete 606-budget baseline', () => {
  for (const [id, amount] of [["132681",363000],["1598",16300000],["112638",5100000],["131461",627000],["112372",3400000],["264",7600000],["211",8500000],["280",27300000],["111701",8000000],["263",6700000],["266",10300000],["101047",9700000],["393",16700000],["1884",7400000],["1874",7000000],["267",9200000],["101059",16800000],["101100",10400000],["110468",6200000],["100135",7200000],["113888",4400000],["100325",1600000],["110075",2000000],["543",1500000],["143",1400000],["278",12500000]] as const) {
    assert.equal(fc27ClubGameData(id).budgetEur, amount)
    const entry = (snapshot.clubs as Record<string, unknown[]>)[id][1] as { evidence: { eaTeamId: number; sourceRoster: string; sourceUrl: string } }
    assert.equal(entry.evidence.eaTeamId, Number(id))
    assert.equal(entry.evidence.sourceRoster, '270012')
    assert.equal(new URL(entry.evidence.sourceUrl).pathname.split('/')[2], id)
  }
  assert.equal(createHash('sha256').update(JSON.stringify(beforeSoFifa())).digest('hex'),
    '5007ea07609be9c53f67c00ca7cf3df61b941672b886444b61941731b521a617')
})


test('48 approved budgets preserve their predecessor when the four later references are isolated', () => {
  const baseline = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = baseline.clubs
  for (const [id] of reportedBudgetFinal4) clubs[id][1] = null
  assert.equal(new Set(reportedBudget48.map(([id]) => id)).size, 48)
  for (const [id, budget] of reportedBudget48) {
    assert.equal(fc27ClubGameData(id).budgetEur, budget)
    const entry = clubs[id][1] as { evidence: { eaTeamId: number; sourceEdition: string; sourceUrl: string; access: string; initialDefaultSettingsProven: boolean } }
    assert.equal(entry.evidence.eaTeamId, Number(id))
    assert.equal(entry.evidence.sourceEdition, 'FC27')
    assert.equal(new URL(entry.evidence.sourceUrl).hostname, 'www.fifacm.com')
    assert.equal(entry.evidence.access, 'PUBLIC_SEARCH_INDEX')
    assert.equal(entry.evidence.initialDefaultSettingsProven, false)
    clubs[id][1] = null
  }
  for (const [id, amount] of reportedBudgetFinal4) assert.equal(fc27ClubGameData(id).budgetEur, amount)
  assert.equal(createHash('sha256').update(JSON.stringify(baseline)).digest('hex'), '72192cee4daff9812e83813164b393774d9e2004cd6092714e602c83d00a9211')
})


test('four approved GAME budget references preserve every previous value and native star', () => {
  const original = structuredClone(snapshot)
  const clubs: Record<string, unknown[]> = original.clubs
  assert.equal(new Set(reportedBudgetFinal4.map(([id]) => id)).size, 4)
  for (const [id, amount] of reportedBudgetFinal4) {
    assert.equal(fc27ClubGameData(id).budgetEur, amount)
    const value = clubs[id][1] as { evidence: { eaTeamId: number; context: string; initialDefaultSettingsProven: boolean; sourceUrl: string } }
    assert.equal(value.evidence.eaTeamId, Number(id))
    assert.equal(value.evidence.context, 'CAREER_TRANSFER_BUDGET_REFERENCE')
    assert.equal(value.evidence.initialDefaultSettingsProven, false)
    assert.equal(new URL(value.evidence.sourceUrl).hostname, 'www.fifacm.com')
    clubs[id][1] = null
  }
  assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'), '84c60ca6442b107aa456232c15b58fe81dd5eb8b2ac87a55417bc189f49ba683')
})
