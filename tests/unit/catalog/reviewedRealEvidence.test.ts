import assert from 'node:assert/strict'
import test from 'node:test'
import { fillRealEconomicGaps, reviewedRealClauseCell, reviewedRealClub, reviewedRealMarketCell, verifiedClubContractCell, type ReviewedRealClub } from '../../../lib/realEconomicGaps'

const identity = { id: 'player-1', eaId: '80520', dateOfBirth: '2008-06-26' }
const entry = { playerId: identity.id, eaId: identity.eaId, birthDate: identity.dateOfBirth,
  club: 'Parma', source: 'https://club.example/announcement', identitySource: 'https://league.example/profile',
  checkedOn: '2026-12-18', reviewAfter: '2027-01-17', loan: { lender: 'Lanús', endsAt: '2027-06-30' } }

test('documentary Real membership requires exact identity and a current review window', () => {
  assert.equal(reviewedRealClub(entry, identity, '2026-12-18')?.loan?.endsAt, '2027-06-30')
  assert.equal(reviewedRealClub(entry, { ...identity, dateOfBirth: '2008-06-25' }, '2026-12-18'), null)
  assert.equal(reviewedRealClub(entry, identity, '2027-01-18'), null)
  assert.equal(reviewedRealClub({ ...entry, reviewAfter: '2027-12-18' }, identity, '2027-07-01'), null)
})

test('an exact contractual date keeps its original precision and its identity binding', () => {
  const dated = { ...entry, contract: { context:'REAL', precision:'DAY', expiresYear:2028,
    expiresMonth:6, expiresDay:30, source:entry.source, club:entry.club } }
  assert.equal(verifiedClubContractCell(dated, identity.id, identity.eaId, 'en', identity.dateOfBirth)?.value, '30/06/2028')
  assert.equal(verifiedClubContractCell(dated, identity.id, identity.eaId, 'en', '2008-06-25'), null)
  assert.equal(verifiedClubContractCell({ ...dated, contract: { ...dated.contract, expiresDay:31 } },
    identity.id, identity.eaId, 'en', identity.dateOfBirth), null)
})

test('a licensed market estimate keeps its source and recuses after a known club change', () => {
  const dated: ReviewedRealClub = { ...entry, market:{amount:710000,currency:'EUR',provider:'OpenFootballBase',
    season:'2026/27',snapshotDate:'2026-12-17',playerQid:'Q123'} }
  assert.match(reviewedRealMarketCell(dated,'Parma','pt')?.source ?? '', /Estimativa externa.*OpenFootballBase/)
  assert.equal(reviewedRealMarketCell(dated,'Different club','en'),null)
  assert.equal(reviewedRealMarketCell({ ...dated, market:{...dated.market!,snapshotDate:'2027-01-01'} },null,'pt'),null)
})

test('reports a scoped international clause only for a current Real binding and open field', () => {
  const candidate: ReviewedRealClub = { ...entry, clause: { amount: 100000000, currency: 'EUR', scope: 'INTERNATIONAL',
    evidenceDate: '2026-05-16', source: 'https://press.example/report' } }
  const approved = reviewedRealClub(candidate, identity, '2026-12-18')
  const cell = reviewedRealClauseCell(approved, 'Parma', 'en')
  assert.match(cell?.source ?? '', /Reported international release clause.*2026-05-16/)
  assert.equal(reviewedRealClauseCell(approved, 'Another club', 'pt'), null)
  assert.equal(reviewedRealClauseCell(reviewedRealClub(candidate, identity, '2027-01-18'), null, 'pt'), null)
  assert.equal(reviewedRealClauseCell({ ...candidate, clause: {...candidate.clause!, amount: 0} }, 'Parma', 'pt'), null)
  assert.equal(fillRealEconomicGaps({ salary:null, contract:null, clause:null },
    { salary:null, contract:null, clause:cell }, {clause:true}).clause, null)
})
