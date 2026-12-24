import * as birthIdentity from '../../../lib/fc27BirthReferencePolicy'
import test from 'node:test'
import assert from 'node:assert/strict'
import { careerView, FC27_POLICY, fc27PublicationReady, classifyCareerIdentity, careerEconomicCells, preferExistingReal,
  type FC27Gate, type SaveEconomicRow } from '../../../lib/fc27Economics'
import { prepareFC27Writes } from '../../../services/fc27EconomicPreparation'
import { economicFingerprint } from '../../../lib/economicData/value'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as fc27 from '../../../lib/fc27Economics'
import { preflightFC27 } from '../../../services/fc27EconomicPreflight'

const approved: FC27Gate = { enabled: true, currency: 'EUR', period: 'WEEK', unitEvidence: 'TEST_ONLY',
  commercialRights: 'CONFIRMED', rightsEvidence: 'TEST_ONLY', artifactHash: 'a'.repeat(64) }
const row: SaveEconomicRow = { eaId: 231747, wageOriginalRaw: 600962, contractValidUntilRaw: 2029,
  releaseClauseRaw: 0, birthDate: '1998-12-20', fictionalEvidence: null }
const local = { id: 'p', externalId: '231747', birthDate: '1998-12-20', hasRealIdentity: true }

test('user-confirmed EUR/WEEK units do not authorize publication or assert universal UI validation', () => {
  assert.equal(fc27.FC27_UNIT_CONFIRMATION.status, 'USER_CONFIRMED')
  assert.equal(FC27_POLICY.currency, 'EUR')
  assert.equal(FC27_POLICY.period, 'WEEK')
  assert.equal(FC27_POLICY.unitEvidence, fc27.FC27_UNIT_CONFIRMATION.evidenceRef)
  assert.equal(FC27_POLICY.commercialRights, 'CONFIRMED')
  assert.equal(fc27.FC27_RELEASE_BINDING.rightsEvidenceType, 'USER_CONFIRMED')
  assert.equal(fc27PublicationReady(FC27_POLICY), false)
  assert.equal(careerView(row, approved)?.salary?.amount, row.wageOriginalRaw)
})

test('FC27 default policy and every incomplete gate reject publication', () => {
  assert.equal(fc27PublicationReady(FC27_POLICY), false)
  assert.equal(careerView(row, FC27_POLICY), undefined)
  for (const override of [{ enabled: false }, { currency: null }, { period: null }, { unitEvidence: null },
    { commercialRights: 'UNKNOWN' as const }, { rightsEvidence: null }, { artifactHash: null }])
    assert.equal(fc27PublicationReady({ ...approved, ...override }), false)
})

test('owner authorization cannot bypass the pending commercial or technical gates', () => {
  const operational = { ...FC27_POLICY, enabled: true, artifactHash: 'a'.repeat(64), commercialRights: 'UNKNOWN' as const, rightsEvidence: null }
  assert.equal(operational.commercialRights, 'UNKNOWN')
  assert.equal(fc27PublicationReady(operational), false)
  assert.equal(fc27PublicationReady({ ...operational, operationalAuthorizationRef: 'unapproved' }), false)
  assert.equal(fc27PublicationReady({ ...operational, artifactHash: null }), false)
})
test('EA identity never matches by name; DOB, duplicates and fictional real conflicts stop writes', () => {
  assert.equal(classifyCareerIdentity(row, [local]), 'GAME_AND_REAL')
  assert.equal(classifyCareerIdentity(row, [{ ...local, hasRealIdentity: false }]), 'GAME_ONLY')
  assert.equal(classifyCareerIdentity(undefined, [local]), 'REAL_ONLY')
  assert.equal(classifyCareerIdentity(row, []), 'UNMATCHED')
  assert.equal(classifyCareerIdentity(row, [local, local]), 'IDENTITY_CONFLICT')
  assert.equal(classifyCareerIdentity(row, [{ ...local, birthDate: '1999-01-01' }]), 'IDENTITY_CONFLICT')
  assert.equal(classifyCareerIdentity({ ...row, fictionalEvidence: 'YOUTH_TABLE' }, [local]), 'IDENTITY_CONFLICT')
})
test('zero clauses remain unknown; year precision and explicit game reference are preserved', () => {
  const view = careerView(row, approved)!
  assert.deepEqual(view.clause, { status: 'UNKNOWN', amount: null, currency: null })
  const cells = careerEconomicCells(view, 'pt', 'REAL')
  assert.equal(cells.contract?.value, '2029')
  assert.match(cells.salary!.source, /não é contrato real confirmado/)
  assert.equal(cells.clause, null)
  const existing = { salary: { value: 'existing', source: 'verified' }, contract: null,
    clause: { value: 'Sem cláusula', source: 'existing' } }
  assert.equal(preferExistingReal(existing, cells).salary, cells.salary)
  assert.equal(preferExistingReal(existing, { salary: null, contract: null, clause: null }).salary, existing.salary)
  assert.equal(preferExistingReal(existing, cells).clause, existing.clause)
})
test('plans are idempotent stage-only and contain no market or real-world writes', () => {
  assert.equal(prepareFC27Writes([row], [local], FC27_POLICY).writes.length, 0)
  assert.throws(() => prepareFC27Writes([row], [local], approved), /OBSERVATION_TIME/)
  const time = '2026-12-03T14:00:00Z'
  const a = prepareFC27Writes([row], [local], approved, time)
  const b = prepareFC27Writes([row], [local], approved, time)
  assert.deepEqual(a, b)
  assert.equal(a.writes.length, 3)
  for (const w of a.writes) { assert.notEqual(w.state.field, 'MARKET_VALUE'); assert.equal(w.state.context, 'EA_CAREER');
    assert.equal(w.selectCurrent, false); assert.match(economicFingerprint(w.state), /^[a-f0-9]{64}$/) }
  assert.throws(() => economicFingerprint({ ...a.writes[0].state, provider: 'OTHER_PROVIDER' }), /METADATA_INVALID/)
  assert.throws(() => economicFingerprint({ ...a.writes[0].state, field: 'MARKET_VALUE' }), /METADATA_INVALID/)
  assert.throws(() => economicFingerprint({ ...a.writes[0].state,
    metadata: { ...a.writes[0].state.metadata, fc27RealIdentityRef: 'UNKNOWN' } }), /FC27_IDENTITY_METADATA_INVALID/)
  assert.equal(a.writes.find(w => w.state.field === 'RELEASE_CLAUSE')?.state.presence, 'ABSENT')
  assert.throws(() => prepareFC27Writes([row, row], [local], FC27_POLICY), /DUPLICATE/)
})

test('documentary real identity needs no external API ID and is pinned to EA ID and DOB', async () => {
  const evidence = { eaId: row.eaId, birthDate: row.birthDate!, status: 'REAL_CONFIRMED' as const,
    evidenceRef: 'reviewed-identity-manifest:exact-ea-dob-and-documentary-history' }
  const documented = { ...local, hasRealIdentity: false, realIdentityEvidence: evidence }
  assert.equal(classifyCareerIdentity(row, [documented]), 'GAME_AND_REAL')
  assert.equal(classifyCareerIdentity(row, [{ ...documented, realIdentityEvidence: { ...evidence, eaId: 1 } }]), 'IDENTITY_CONFLICT')
  assert.equal(classifyCareerIdentity({ ...row, fictionalEvidence: 'YOUTH' }, [documented]), 'IDENTITY_CONFLICT')
  const fictional = { ...documented, realIdentityEvidence: { ...evidence, status: 'FICTIONAL_CONFIRMED' as const } }
  assert.equal(classifyCareerIdentity(row, [fictional]), 'FICTIONAL_GAME_PLAYER')
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', {
    'server-only': {}, '../lib/fc27BirthReferencePolicy': birthIdentity, '../lib/fc27EaIdentityPolicy': { FC27_EA_IDENTITY_POLICY: { enabled: false, artifactHash: 'disabled' } }, '../lib/fc27Economics': fc27, '../lib/prismaReadOnly': {},
  })
  let plans = prepareFC27Writes([row], [documented], approved, '2026-12-03T14:00:00Z').writes
  let dob = new Date(row.birthDate!)
  const tx = { player: { findMany: async () => [{ id: local.id, externalId: local.externalId, dateOfBirth: dob }] },
    playerEconomicState: { findMany: async () => plans.map(({ state }) => ({ ...state,
      amount: state.amount === null ? null : { toString: () => state.amount!, greaterThan: (n: number) => Number(state.amount) > n },
      contractUntil: state.contractUntil ? new Date(state.contractUntil) : null,
    })) } } as unknown as Parameters<typeof reader.readFC27EconomicBatch>[0]
  assert.equal((await reader.readFC27EconomicBatch(tx, [local.id], 'REAL', approved)).get(local.id)?.salary?.amount, row.wageOriginalRaw)
  dob = new Date('1900-01-01')
  assert.equal((await reader.readFC27EconomicBatch(tx, [local.id], 'REAL', approved)).size, 0)
  dob = new Date(row.birthDate!)
  for (const identity of [{ ...local, hasRealIdentity: false }, fictional]) {
    plans = prepareFC27Writes([row], [identity], approved, '2026-12-03T14:00:00Z').writes
    assert.equal((await reader.readFC27EconomicBatch(tx, [local.id], 'REAL', approved)).size, 0)
    assert.equal((await reader.readFC27EconomicBatch(tx, [local.id], 'GAME', approved)).size, 1)
  }
})
test('disabled server reader opens no database; unverified destination is rejected before transaction', async () => {
  let calls = 0
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', {
    'server-only': {}, '../lib/fc27BirthReferencePolicy': birthIdentity, '../lib/fc27EaIdentityPolicy': { FC27_EA_IDENTITY_POLICY: { enabled: false, artifactHash: 'disabled' } }, '../lib/fc27Economics': fc27,
    '../lib/prismaReadOnly': { withPrismaReadOnly: () => { calls++; throw Error('FORBIDDEN') } },
  })
  assert.equal(await reader.readFC27Economics('p', 'GAME'), undefined)
  assert.equal(await reader.readFC27Economics('p', 'REAL'), undefined)
  const db = { $transaction: async () => { calls++; throw Error('FORBIDDEN') } } as unknown as Parameters<typeof preflightFC27>[0]
  await assert.rejects(preflightFC27(db, [], { databaseId: 'unknown', consoleEvidenceRef: '' }), /DESTINATION/)
  assert.equal(calls, 0)
})

test('batch projection pins EA ownership and approved artifact, rejecting duplicate/revoked fields without N+1', async () => {
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', {
    'server-only': {}, '../lib/fc27BirthReferencePolicy': birthIdentity, '../lib/fc27EaIdentityPolicy': { FC27_EA_IDENTITY_POLICY: { enabled: false, artifactHash: 'disabled' } }, '../lib/fc27Economics': fc27, '../lib/prismaReadOnly': {},
  })
  let playerReads = 0, stateReads = 0
  const decimal = (n: number) => ({ toString: () => String(n), greaterThan: (v: number) => n > v })
  const metadata = prepareFC27Writes([row], [local], approved, '2026-12-03T14:00:00Z').writes[0].state.metadata
  const common = { playerId: 'p', providerPlayerId: 'EA_231747', confidence: 'HIGH', matchState: 'MATCHED', metadata,
    amount: null, currency: null, period: null, contractUntil: null, datePrecision: null }
  let states = [
    { ...common, field: 'WAGE_WEEKLY', presence: 'VALUE', status: 'VALID', amount: decimal(600962), currency: 'EUR', period: 'WEEK' },
    { ...common, field: 'CONTRACT_UNTIL', presence: 'VALUE', status: 'VALID', contractUntil: new Date('2029-01-01'), datePrecision: 'YEAR' },
    { ...common, field: 'RELEASE_CLAUSE', presence: 'ABSENT', status: 'MISSING' },
  ]
  const tx = { player: { findMany: async () => { playerReads++; return [{ id: 'p', externalId: '231747', dateOfBirth: new Date('1998-12-20') }] } },
    playerEconomicState: { findMany: async () => { stateReads++; return states } } } as unknown as Parameters<typeof reader.readFC27EconomicBatch>[0]
  const values = await reader.readFC27EconomicBatch(tx, ['p'], 'REAL', approved)
  assert.equal(values.get('p')?.salary?.amount, 600962)
  assert.equal(values.get('p')?.clause.status, 'UNKNOWN')
  assert.equal(playerReads, 1); assert.equal(stateReads, 1)
  states = [...states, states[0]]
  assert.equal((await reader.readFC27EconomicBatch(tx, ['p'], 'GAME', approved)).size, 0)
  states = states.slice(0, 3).map(s => ({ ...s, status: 'REVOKED' }))
  assert.equal((await reader.readFC27EconomicBatch(tx, ['p'], 'GAME', approved)).size, 0)
  const calls = stateReads
  await assert.rejects(reader.readFC27EconomicBatch(tx, Array(5001).fill('p'), 'GAME', approved), /BATCH_LIMIT/)
  assert.equal(stateReads, calls)
})
