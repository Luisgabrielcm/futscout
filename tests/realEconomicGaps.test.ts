import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { gameGapCells, fillRealEconomicGaps, type PublishedGameGapEntry } from '../lib/realEconomicGaps'
import release from '../lib/realEconomicGapRelease.json'
import { loadCatalogModule } from './helpers/loadCatalogModule'
import * as fc27 from '../lib/fc27Economics'
import { withoutWeeklyUnit } from '../lib/playerCareerPresentation'

const reference: PublishedGameGapEntry = { playerId: 'p', eaId: '12', fields: {
  salary: { values: { pt: '£ 95.000', en: '£ 95,000' }, sourceContext: 'GAME', verifiedReal: false, provenance: { provider: 'EA', recordId: 'source' } },
  contract: { values: { pt: '2029', en: '2029' }, sourceContext: 'GAME', verifiedReal: false, provenance: {} },
  clause: { values: { pt: '€ 1.000.000', en: '€ 1,000,000' }, sourceContext: 'GAME', verifiedReal: false, provenance: {} },
} }
const empty = { salary: null, contract: null, clause: null }
test('fills each missing field independently without changing existing zero, NO, precision or formatting', () => {
  const existing = { salary: { value: '€ 0', source: 'Real' }, contract: null,
    clause: { value: 'No clause', source: 'owner' } }
  const after = fillRealEconomicGaps(existing, gameGapCells(reference, 'p', '12', 'en'))
  assert.equal(after.salary, existing.salary); assert.equal(after.clause, existing.clause)
  assert.equal(after.contract?.value, '2029'); assert.equal(existing.contract, null)
  assert.deepEqual(fillRealEconomicGaps(empty, empty), empty)
})
test('exact player identity and owner-owned absent fields remain protected', () => {
  assert.deepEqual(gameGapCells(reference, 'other', '12', 'pt'), empty)
  assert.deepEqual(gameGapCells(reference, 'p', '13', 'pt'), empty)
  assert.deepEqual(fillRealEconomicGaps(empty, gameGapCells(reference, 'p', '12', 'pt'), { salary: true, contract: true, clause: true }), empty)
})
for (const locale of ['pt', 'en'] as const) test(`${locale}: frozen Game values retain original separators and are not verified Real`, () => {
  const cells = gameGapCells(reference, 'p', '12', locale)
  assert.equal(cells.salary?.value, locale === 'pt' ? '£ 95.000' : '£ 95,000')
  assert.match(cells.salary!.source, locale === 'pt' ? /dado real não confirmado/ : /real-world figure unverified/)
  assert.equal(reference.fields.salary?.verifiedReal, false)
})
test('release contains only exact, already-published FC27 Game values with original record provenance', () => {
  assert.equal(release.baseProductionSha, 'd497a2e67caebdbe82727bb57763dfd689ae7311')
  const ids = new Set<string>()
  for (const entry of release.entries) {
    assert(!ids.has(entry.playerId)); ids.add(entry.playerId)
    for (const [field, ref] of Object.entries(entry.fields)) {
      assert.equal(ref.sourceContext, 'GAME'); assert.equal(ref.verifiedReal, false)
      assert.equal(ref.provenance.provider, 'FC27_CAREER')
      const source = ref.provenance.sourceRecords[0]
      assert.equal(source.playerId, entry.playerId); assert.equal(source.providerPlayerId, `EA_${entry.eaId}`)
      assert.equal(source.metadata.sourceVersion, fc27.FC27_SAVE_SHA)
      assert.match(source.contentHash, /^[a-f0-9]{64}$/)
      const view = { salary: { amount: Number(source.amount), currency: 'EUR', period: 'WEEK' as const },
        contractYear: field === 'contract' ? new Date(source.contractUntil!).getUTCFullYear() : 2030,
        clause: { status: 'YES' as const, amount: Number(source.amount), currency: 'EUR' }, source: 'EA SPORTS FC 27' as const }
      for (const locale of ['pt', 'en'] as const) {
        const cell = fc27.careerEconomicCells(view, locale, 'GAME')[field as keyof typeof empty]
        assert.equal(ref.values[locale], field === 'salary' ? withoutWeeklyUnit(cell?.value) : cell?.value)
      }
    }
  }
})
for (const locale of ['pt', 'en'] as const) test(`${locale}: public markup adds no provenance, labels, components or weekly suffix`, async () => {
  const Component = loadCatalogModule<{default: (p: {playerId:string;eaId:string;locale:'pt'|'en'})=>Promise<React.ReactElement|null>}>('app/components/PlayerPublishedEconomics.tsx', {
    '../../lib/realEconomicReadGate': {canReadRealEconomics:()=>false},
    '../../services/realEconomicGapReferences.server': {readReviewedRealClub:()=>null,readRealEconomicGapReference:()=>gameGapCells(reference,'p','12',locale)},
  }).default
  const html = renderToStaticMarkup(await Component({playerId:'p',eaId:'12',locale}))
  assert.match(html, /£ 95K/); assert.match(html, /2029/)
  assert.doesNotMatch(html, /provenance|verified|source|EA SPORTS|\/semana|\/week|sourceContext/)
  assert.equal((html.match(/<section/g)??[]).length,1); assert.equal((html.match(/<dt>/g)??[]).length,3)
})
for (const locale of ['pt', 'en'] as const) test(`${locale}: an owner update wins over every frozen field; rollback removes only references`, async () => {
  const manual = { salary: {weeklyEur:'1234'}, contract:{until:'2032-06-30'}, clause:{status:'NO'} }
  const Component = (enabled:boolean) => loadCatalogModule<{default:(p:{playerId:string;eaId:string;locale:'pt'|'en'})=>Promise<React.ReactElement|null>}>('app/components/PlayerPublishedEconomics.tsx', {
    '../../lib/realEconomicReadGate': {canReadRealEconomics:()=>true},
    '../../services/realEconomicGapReferences.server': {readReviewedRealClub:()=>null,readRealEconomicGapReference:()=>enabled?gameGapCells(reference,'p','12',locale):empty},
    '../../services/adminEconomic.server': {readManualEconomics:async()=>new Map([['p',manual]]), manualWage:()=>({playerId:'p',weeklyEur:1234,kind:'MANUAL',source:'FutScout',period:null,confidence:'LOW',contractVerified:false,classification:{taxType:'UNKNOWN',composition:'MIXED_UNCLASSIFIED',method:'MANUAL_ENTRY'}})},
  }).default
  const props={playerId:'p',eaId:'12',locale}
  const withReferences=renderToStaticMarkup(await Component(true)(props))
  const withoutReferences=renderToStaticMarkup(await Component(false)(props))
  assert.equal(withReferences,withoutReferences)
  assert.match(withReferences,locale==='pt'?/1,2K/:/1.2K/); assert.match(withReferences,/2032/)
  assert.match(withReferences,locale==='pt'?/Sem cláusula/:/No clause/)
  assert.doesNotMatch(withReferences,/95[.,]000|2029/)
})

test('official Real contract preserves the year and rejects a mismatched identity', async () => {
  const { verifiedClubContractCell } = await import('../lib/realEconomicGaps')
  const contract = { playerId: 'profile-1', eaId: '123', contract: {
    context: 'REAL', precision: 'YEAR', club: 'Verified Club', expiresYear: 2029, source: 'https://example.org/contract',
  } }
  const cell = verifiedClubContractCell(contract, 'profile-1', '123', 'pt')
  assert.deepEqual(cell, {value:'2029',source:'Comunicado oficial · Verified Club',sourceUrl:'https://example.org/contract'})
  assert.equal(verifiedClubContractCell(contract, 'profile-1', '124', 'en'), null)
  assert.equal(verifiedClubContractCell({...contract, contract:{...contract.contract,context:'GAME'}}, 'profile-1', '123', 'en'), null)
})

test('the documented parent club contract keeps month precision and remains a Real gap fill', async () => {
  const { verifiedClubContractCell, fillRealEconomicGaps } = await import('../lib/realEconomicGaps')
  const record = { playerId:'test', eaId:'80520', contract:{ expiresYear:2027, expiresMonth:12,
    precision:'MONTH', context:'REAL', club:'Club Atlético Lanús', source:'https://clublanus.com/example/', loanLender:true } }
  const pt = verifiedClubContractCell(record,'test','80520','pt')
  assert.equal(pt?.value,'12/2027')
  assert.equal(pt?.source,'Contrato principal · Club Atlético Lanús')
  assert.equal(verifiedClubContractCell(record,'test','80520','en')?.value,'2027-12')
  assert.equal(verifiedClubContractCell({...record, contract:{...record.contract, expiresMonth:undefined}},'test','80520','en'),null)
  const current={salary:null,clause:null,contract:{value:'2028',source:'Existing contract'}}
  assert.equal(fillRealEconomicGaps(current,{salary:null,clause:null,contract:pt}).contract?.value,'2028')
})
